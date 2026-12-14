import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import JSZip from 'jszip';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '20mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB per file
    files: 6,
  },
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractXmlTextNodes(xml: string, tagRegex: RegExp): string {
  const chunks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(xml)) !== null) {
    const cleaned = decodeXmlEntities(match[1]).trim();
    if (cleaned) chunks.push(cleaned);
  }
  return chunks.join(' ');
}

async function extractPptxText(buffer: Buffer, fileName: string): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries: { num: number; key: string }[] = [];
  const notesMap = new Map<number, string>();

  zip.forEach((relativePath) => {
    const slideMatch = relativePath.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    if (slideMatch) {
      slideEntries.push({ num: Number(slideMatch[1]), key: relativePath });
    }
    const notesMatch = relativePath.match(/^ppt\/notesSlides\/notesSlide(\d+)\.xml$/i);
    if (notesMatch) {
      notesMap.set(Number(notesMatch[1]), relativePath);
    }
  });

  slideEntries.sort((a, b) => a.num - b.num);

  if (slideEntries.length === 0) {
    throw new Error(`Could not find readable slides inside "${fileName}".`);
  }

  const outputParts: string[] = [`=== Slideshow: ${fileName} (${slideEntries.length} slides) ===`];

  for (const slide of slideEntries) {
    const xml = await zip.file(slide.key)?.async('string');
    if (!xml) continue;

    // Group by paragraph <a:p> so bullet points keep separation
    const paragraphs: string[] = [];
    const pRegex = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
    let pMatch: RegExpExecArray | null;
    while ((pMatch = pRegex.exec(xml)) !== null) {
      const line = extractXmlTextNodes(pMatch[1], /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g);
      if (line) paragraphs.push(line);
    }

    const slideText = paragraphs.join('\n');
    let notesText = '';
    const notePath = notesMap.get(slide.num);
    if (notePath) {
      const noteXml = await zip.file(notePath)?.async('string');
      if (noteXml) {
        notesText = extractXmlTextNodes(noteXml, /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g);
      }
    }

    if (slideText || notesText) {
      let block = `\n[Slide ${slide.num}]\n${slideText}`;
      if (notesText) {
        block += `\n[Speaker Notes ${slide.num}]: ${notesText}`;
      }
      outputParts.push(block);
    }
  }

  return outputParts.join('\n');
}

async function extractDocxText(buffer: Buffer, fileName: string): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) {
    throw new Error(`Could not read document body inside "${fileName}".`);
  }
  const paragraphs: string[] = [];
  const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRegex.exec(docXml)) !== null) {
    const line = extractXmlTextNodes(pMatch[1], /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g);
    if (line) paragraphs.push(line);
  }
  return `=== Document: ${fileName} ===\n${paragraphs.join('\n')}`;
}

interface GeminiInlinePart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

interface GeminiTextPart {
  text: string;
}

type ContentPart = GeminiInlinePart | GeminiTextPart;

const DECK_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Clean, concise study set title inferred from the lecture content.',
    },
    course: {
      type: Type.STRING,
      description: 'Course code or subject area (e.g. "BIO 204", "Macroeconomics", "Art History").',
    },
    summary: {
      type: Type.STRING,
      description: '2-sentence high-level overview of what this lecture covers.',
    },
    keyTakeaways: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 5 essential high-yield takeaways from the lecture.',
    },
    cards: {
      type: Type.ARRAY,
      description: 'Extracted high-yield study flashcards.',
      items: {
        type: Type.OBJECT,
        properties: {
          term: {
            type: Type.STRING,
            description: 'Concise concept name, question prompt, formula name, or key term (2-12 words).',
          },
          definition: {
            type: Type.STRING,
            description: 'Clear, accurate, self-contained answer or definition (1-3 sentences, exam-ready).',
          },
          explanation: {
            type: Type.STRING,
            description: 'Brief intuition, mnemonic, or why-it-matters note to aid memorization.',
          },
          sourceRef: {
            type: Type.STRING,
            description: 'Slide number, section, or topic label where this point came from (e.g. "Slide 4" or "Glycolysis").',
          },
          distractors: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exactly 3 plausible but clearly incorrect alternative definitions/answers for multiple-choice testing.',
          },
        },
        required: ['term', 'definition', 'explanation', 'sourceRef', 'distractors'],
      },
    },
  },
  required: ['title', 'course', 'summary', 'keyTakeaways', 'cards'],
};

app.post('/api/generate-deck', upload.array('files', 6), async (req, res) => {
  try {
    const ai = getGeminiClient();
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
    const requestedTitle = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const requestedCourse = typeof req.body.course === 'string' ? req.body.course.trim() : '';
    const density = typeof req.body.density === 'string' ? req.body.density : 'balanced';
    const focus = typeof req.body.focus === 'string' ? req.body.focus : 'concepts';

    if (files.length === 0 && !notes) {
      res.status(400).json({
        error: 'Please upload at least one slideshow, PDF, document, image, or paste lecture notes.',
      });
      return;
    }

    const parts: ContentPart[] = [];
    const sourceTextSegments: string[] = [];
    const processedFileNames: string[] = [];

    for (const file of files) {
      const ext = path.extname(file.originalname).toLowerCase();
      const mime = (file.mimetype || '').toLowerCase();
      processedFileNames.push(file.originalname);

      if (ext === '.pptx') {
        const text = await extractPptxText(file.buffer, file.originalname);
        sourceTextSegments.push(text);
      } else if (ext === '.docx') {
        const text = await extractDocxText(file.buffer, file.originalname);
        sourceTextSegments.push(text);
      } else if (ext === '.ppt' || ext === '.doc') {
        res.status(400).json({
          error: `Legacy binary file "${file.originalname}" (${ext}) is not directly supported. Please export or save it as .pptx, .docx, or .pdf and upload again.`,
        });
        return;
      } else if (ext === '.pdf' || mime === 'application/pdf') {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: file.buffer.toString('base64'),
          },
        });
      } else if (
        ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ||
        mime.startsWith('image/')
      ) {
        const safeMime = mime.startsWith('image/')
          ? mime
          : ext === '.png'
            ? 'image/png'
            : ext === '.webp'
              ? 'image/webp'
              : 'image/jpeg';
        parts.push({
          inlineData: {
            mimeType: safeMime,
            data: file.buffer.toString('base64'),
          },
        });
      } else {
        // Treat .txt, .md, .csv, .rtf, etc. as text
        const text = file.buffer.toString('utf-8').trim();
        if (text) {
          sourceTextSegments.push(`=== File: ${file.originalname} ===\n${text}`);
        }
      }
    }

    if (notes) {
      sourceTextSegments.push(`=== Pasted Lecture Notes / Transcript ===\n${notes}`);
    }

    const densityMap: Record<string, string> = {
      concise: '10 to 14 high-yield flashcards covering only the single most testable core concepts',
      balanced: '16 to 24 well-paced flashcards covering all major points, mechanisms, and key terms',
      comprehensive: '26 to 38 thorough flashcards covering every important detail, edge case, formula, and sub-concept',
    };

    const focusMap: Record<string, string> = {
      definitions: 'Emphasize crisp terminology, vocabulary, key figures, dates, and precise definitions.',
      concepts: 'Emphasize cause-and-effect mechanisms, conceptual relationships, comparisons, and why things work.',
      exam: 'Emphasize tricky distinctions, exam-style synthesis questions, formulas, exceptions, and common misconceptions.',
    };

    const targetDensity = densityMap[density] ?? densityMap.balanced;
    const targetFocus = focusMap[focus] ?? focusMap.concepts;

    const promptText = [
      'Analyze the provided class slideshow(s), PDF(s), slide images, and/or lecture notes.',
      `Create ${targetDensity}.`,
      targetFocus,
      requestedTitle ? `Use this deck title (or lightly polish if needed): "${requestedTitle}"` : 'Infer a crisp, specific deck title from the lecture material.',
      requestedCourse ? `Use this course/subject label: "${requestedCourse}"` : 'Infer a short course or subject label (e.g., "Organic Chemistry", "PSYC 101", "World History").',
      'Guidelines for flashcards:',
      '- Every card must capture a genuinely important, testable point—skip filler like "Course Logistics", "Office Hours", or slide title pages.',
      '- Keep "term" focused and unambiguous so the student knows exactly what is being asked.',
      '- Keep "definition" concise, accurate, and self-contained (ideal for memorization and written recall).',
      '- Write 3 plausible, same-domain "distractors" per card that could tempt a student who did not study closely, without repeating the correct definition.',
      '- Include a helpful short "explanation" (memory hook, contrast, or intuition) and "sourceRef" (e.g., "Slide 7" or topic heading).',
      sourceTextSegments.length > 0 ? '\n--- EXTRACTED LECTURE CONTENT ---\n' + sourceTextSegments.join('\n\n') : '',
    ]
      .filter(Boolean)
      .join('\n');

    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction:
          'You are an expert university study coach and instructional designer. Extract the highest-yield, exam-relevant points from student lecture materials into crystal-clear flashcards with plausible multiple-choice distractors.',
        responseMimeType: 'application/json',
        responseSchema: DECK_RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({
      ...parsed,
      sourceFiles: processedFileNames,
    });
  } catch (err: unknown) {
    console.error('Error in /api/generate-deck:', err);
    const message = err instanceof Error ? err.message : 'Failed to process lecture material.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/generate-more-cards', async (req, res) => {
  try {
    const ai = getGeminiClient();
    const { deckTitle, course, existingTerms, extraNotes, count = 6, focus = 'exam' } = req.body ?? {};

    if (!deckTitle && !extraNotes) {
      res.status(400).json({ error: 'Deck title or additional lecture notes are required.' });
      return;
    }

    const schema = {
      type: Type.OBJECT,
      properties: {
        cards: DECK_RESPONSE_SCHEMA.properties.cards,
      },
      required: ['cards'],
    };

    const existingList = Array.isArray(existingTerms) ? existingTerms.slice(0, 60).join('; ') : '';

    const prompt = [
      `We are expanding an existing study deck titled "${deckTitle || 'Class Lecture'}" (${course || 'General'}).`,
      `Generate ${Math.min(Math.max(Number(count) || 6, 3), 15)} NEW, non-duplicate flashcards.`,
      focus === 'exam'
        ? 'Focus on deeper exam edge cases, comparisons, applications, and tricky follow-up concepts.'
        : 'Focus on foundational concepts and clear definitions.',
      existingList ? `Do NOT duplicate these already-covered terms: ${existingList}` : '',
      extraNotes ? `Incorporate these additional notes/slides:\n${String(extraNotes).slice(0, 20000)}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are an expert study coach expanding a student flashcard deck with high-yield, non-redundant cards.',
        responseMimeType: 'application/json',
        responseSchema: schema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"cards":[]}').trim());
    res.json(parsed);
  } catch (err: unknown) {
    console.error('Error in /api/generate-more-cards:', err);
    const message = err instanceof Error ? err.message : 'Failed to generate additional flashcards.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/explain-card', async (req, res) => {
  try {
    const ai = getGeminiClient();
    const { term, definition, deckTitle } = req.body ?? {};

    if (!term || !definition) {
      res.status(400).json({ error: 'Term and definition are required.' });
      return;
    }

    const schema = {
      type: Type.OBJECT,
      properties: {
        simpleExplanation: {
          type: Type.STRING,
          description: 'Plain-language intuitive breakdown in 1-2 sentences.',
        },
        mnemonic: {
          type: Type.STRING,
          description: 'A memorable hook, analogy, or quick memory trick.',
        },
        examTip: {
          type: Type.STRING,
          description: 'What professors typically test or watch out for on this topic.',
        },
      },
      required: ['simpleExplanation', 'mnemonic', 'examTip'],
    };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Deck: ${deckTitle || 'Study Set'}\nTerm: ${term}\nDefinition: ${definition}\nGive a super clear intuitive explanation, a memorable mnemonic/analogy, and an exam tip.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: schema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err: unknown) {
    console.error('Error in /api/explain-card:', err);
    const message = err instanceof Error ? err.message : 'Failed to generate card explanation.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio Study Studio running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
