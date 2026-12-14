import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { Deck, Flashcard } from '../types/study';
import { createCardId, createDeckId } from '../utils/storage';

interface CreateDeckViewProps {
  onBack: () => void;
  onSaveDeck: (deck: Deck) => void;
}

type DensityOption = 'concise' | 'balanced' | 'comprehensive';
type FocusOption = 'definitions' | 'concepts' | 'exam';

interface DraftCard {
  id: string;
  term: string;
  definition: string;
  explanation?: string;
  sourceRef?: string;
  distractors?: string[];
}

export const CreateDeckView: React.FC<CreateDeckViewProps> = ({ onBack, onSaveDeck }) => {
  const [modeTab, setModeTab] = useState<'ai' | 'manual'>('ai');
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [notes, setNotes] = useState('');
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [density, setDensity] = useState<DensityOption>('balanced');
  const [focus, setFocus] = useState<FocusOption>('concepts');

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Review / Manual editor state
  const [generatedPreview, setGeneratedPreview] = useState<{
    title: string;
    course: string;
    summary: string;
    keyTakeaways: string[];
    sourceFiles: string[];
    cards: DraftCard[];
  } | null>(null);

  const [manualCards, setManualCards] = useState<DraftCard[]>([
    { id: createCardId(), term: '', definition: '', explanation: '' },
    { id: createCardId(), term: '', definition: '', explanation: '' },
    { id: createCardId(), term: '', definition: '', explanation: '' },
  ]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFilesSelected = (incoming: FileList | null) => {
    if (!incoming) return;
    setErrorMsg(null);
    const list = Array.from(incoming);
    setFiles((prev) => {
      const combined = [...prev];
      for (const f of list) {
        if (combined.length >= 6) break;
        const exists = combined.some((c) => c.name === f.name && c.size === f.size);
        if (!exists) combined.push(f);
      }
      return combined;
    });
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (files.length === 0 && !notes.trim()) {
      setErrorMsg('Please upload at least one slideshow/document or paste your lecture notes.');
      return;
    }

    setIsGenerating(true);
    try {
      const formData = new FormData();
      for (const file of files) {
        formData.append('files', file);
      }
      if (notes.trim()) formData.append('notes', notes.trim());
      if (title.trim()) formData.append('title', title.trim());
      if (course.trim()) formData.append('course', course.trim());
      formData.append('density', density);
      formData.append('focus', focus);

      const res = await fetch('/api/generate-deck', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate flashcards from lecture.');
      }

      if (!Array.isArray(data.cards) || data.cards.length === 0) {
        throw new Error('No flashcards could be extracted. Try adding more detailed lecture text.');
      }

      setGeneratedPreview({
        title: data.title || title.trim() || 'Untitled Lecture Deck',
        course: data.course || course.trim() || 'General',
        summary: data.summary || '',
        keyTakeaways: Array.isArray(data.keyTakeaways) ? data.keyTakeaways : [],
        sourceFiles: Array.isArray(data.sourceFiles) ? data.sourceFiles : [],
        cards: data.cards.map((c: Omit<DraftCard, 'id'>) => ({
          id: createCardId(),
          term: c.term || '',
          definition: c.definition || '',
          explanation: c.explanation || '',
          sourceRef: c.sourceRef || '',
          distractors: Array.isArray(c.distractors) ? c.distractors : [],
        })),
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong while generating.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSavePreviewDeck = () => {
    if (!generatedPreview) return;
    const validCards: Flashcard[] = generatedPreview.cards
      .filter((c) => c.term.trim() && c.definition.trim())
      .map((c) => ({
        id: c.id,
        term: c.term.trim(),
        definition: c.definition.trim(),
        explanation: c.explanation?.trim() || undefined,
        sourceRef: c.sourceRef?.trim() || undefined,
        distractors: c.distractors,
        mastery: 'new',
        correctStreak: 0,
        timesSeen: 0,
        timesMissed: 0,
      }));

    if (validCards.length === 0) {
      setErrorMsg('Please keep at least one card with both a term and definition.');
      return;
    }

    const now = new Date().toISOString();
    const newDeck: Deck = {
      id: createDeckId(),
      title: generatedPreview.title.trim() || 'Untitled Lecture Deck',
      course: generatedPreview.course.trim() || 'General',
      summary:
        generatedPreview.summary.trim() ||
        `Study deck covering ${validCards.length} key concepts.`,
      keyTakeaways: generatedPreview.keyTakeaways,
      sourceFiles: generatedPreview.sourceFiles,
      cards: validCards,
      createdAt: now,
      updatedAt: now,
    };

    onSaveDeck(newDeck);
  };

  const handleSaveManualDeck = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const validCards: Flashcard[] = manualCards
      .filter((c) => c.term.trim() && c.definition.trim())
      .map((c) => ({
        id: c.id,
        term: c.term.trim(),
        definition: c.definition.trim(),
        explanation: c.explanation?.trim() || undefined,
        mastery: 'new',
        correctStreak: 0,
        timesSeen: 0,
        timesMissed: 0,
      }));

    if (!title.trim()) {
      setErrorMsg('Please enter a deck title.');
      return;
    }
    if (validCards.length < 2) {
      setErrorMsg('Please add at least 2 complete flashcards.');
      return;
    }

    const now = new Date().toISOString();
    onSaveDeck({
      id: createDeckId(),
      title: title.trim(),
      course: course.trim() || 'General',
      summary: `Custom deck with ${validCards.length} flashcards.`,
      keyTakeaways: [],
      sourceFiles: [],
      cards: validCards,
      createdAt: now,
      updatedAt: now,
    });
  };

  // Review stage after AI extraction
  if (generatedPreview) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setGeneratedPreview(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Upload</span>
          </button>

          <button
            type="button"
            onClick={handleSavePreviewDeck}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Save Deck & Start Studying ({generatedPreview.cards.length} cards)</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Deck Title</label>
              <input
                type="text"
                value={generatedPreview.title}
                onChange={(e) =>
                  setGeneratedPreview({ ...generatedPreview, title: e.target.value })
                }
                className="w-full px-3 py-2 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Course / Subject</label>
              <input
                type="text"
                value={generatedPreview.course}
                onChange={(e) =>
                  setGeneratedPreview({ ...generatedPreview, course: e.target.value })
                }
                className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {generatedPreview.summary && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-1">Lecture Summary</p>
              <p className="text-sm text-slate-700 leading-relaxed">{generatedPreview.summary}</p>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Review & Edit Extracted Cards
            </h2>
            <button
              type="button"
              onClick={() =>
                setGeneratedPreview({
                  ...generatedPreview,
                  cards: [
                    ...generatedPreview.cards,
                    { id: createCardId(), term: '', definition: '', explanation: '' },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Card</span>
            </button>
          </div>

          {generatedPreview.cards.map((card, idx) => (
            <div
              key={card.id}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono-tabular font-medium">
                  Card {String(idx + 1).padStart(2, '0')}
                  {card.sourceRef ? ` · ${card.sourceRef}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setGeneratedPreview({
                      ...generatedPreview,
                      cards: generatedPreview.cards.filter((c) => c.id !== card.id),
                    })
                  }
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Remove card"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Term / Prompt</label>
                  <textarea
                    rows={2}
                    value={card.term}
                    onChange={(e) => {
                      const next = [...generatedPreview.cards];
                      next[idx] = { ...card, term: e.target.value };
                      setGeneratedPreview({ ...generatedPreview, cards: next });
                    }}
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Definition / Answer</label>
                  <textarea
                    rows={2}
                    value={card.definition}
                    onChange={(e) => {
                      const next = [...generatedPreview.cards];
                      next[idx] = { ...card, definition: e.target.value };
                      setGeneratedPreview({ ...generatedPreview, cards: next });
                    }}
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Library</span>
        </button>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setModeTab('ai')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              modeTab === 'ai'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Extract from Slides & Notes
          </button>
          <button
            type="button"
            onClick={() => setModeTab('manual')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              modeTab === 'manual'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Create Manually
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          {modeTab === 'ai'
            ? 'Upload Class Slideshows & Lectures'
            : 'Create a Custom Flashcard Deck'}
        </h1>
        <p className="text-sm text-slate-600">
          {modeTab === 'ai'
            ? 'Drop PowerPoint decks (.pptx), PDFs, Word docs (.docx), slide photos, or paste lecture transcripts. Important concepts and quiz distractors are extracted automatically.'
            : 'Build your own set of terms and definitions from scratch.'}
        </p>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {modeTab === 'ai' ? (
        <form onSubmit={handleGenerate} className="space-y-6">
          {/* File Dropzone */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilesSelected(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/60'
                  : 'border-slate-300 hover:border-slate-400 bg-slate-50/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pptx,.pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <div className="mx-auto w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                Drop lecture slides or click to browse
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Supports up to 6 files per deck: PowerPoint (.pptx), PDF (.pdf), Word (.docx), Text
                (.txt, .md), or slide screenshots (.png, .jpg)
              </p>
            </div>

            {files.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  Attached files ({files.length}/6)
                </p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {files.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="font-medium text-slate-800 truncate">{file.name}</span>
                        <span className="text-xs text-slate-400 font-mono-tabular shrink-0">
                          {formatSize(file.size)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                        aria-label={`Remove ${file.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Paste Notes */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Paste Lecture Notes, Transcript, or Study Guide (optional)
              </label>
              <textarea
                rows={5}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Paste slide bullets, professor transcript, or textbook excerpts here..."
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>

            {/* Metadata + Extraction Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Deck Title (optional — auto-detected if blank)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Week 5: Action Potentials & Synapses"
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Course / Subject (optional)
                </label>
                <input
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="e.g. NEURO 301"
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Card Depth
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {[
                    { id: 'concise', label: 'Concise' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'comprehensive', label: 'Deep Cram' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDensity(opt.id as DensityOption)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        density === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Extraction Focus
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {[
                    { id: 'definitions', label: 'Key Terms' },
                    { id: 'concepts', label: 'Concepts' },
                    { id: 'exam', label: 'Exam Prep' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFocus(opt.id as FocusOption)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        focus === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing slides & extracting key points...</span>
                </>
              ) : (
                <span>Generate Flashcards</span>
              )}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSaveManualDeck} className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Deck Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Organic Chemistry Functional Groups"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Course</label>
              <input
                type="text"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g. CHEM 210"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="space-y-3">
            {manualCards.map((card, idx) => (
              <div
                key={card.id}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono-tabular font-medium">
                    Card {String(idx + 1).padStart(2, '0')}
                  </span>
                  {manualCards.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setManualCards((prev) => prev.filter((c) => c.id !== card.id))
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Term or prompt"
                    value={card.term}
                    onChange={(e) => {
                      const next = [...manualCards];
                      next[idx] = { ...card, term: e.target.value };
                      setManualCards(next);
                    }}
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                  <input
                    type="text"
                    placeholder="Definition or answer"
                    value={card.definition}
                    onChange={(e) => {
                      const next = [...manualCards];
                      next[idx] = { ...card, definition: e.target.value };
                      setManualCards(next);
                    }}
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setManualCards((prev) => [
                  ...prev,
                  { id: createCardId(), term: '', definition: '', explanation: '' },
                ])
              }
              className="w-full py-3 border border-dashed border-slate-300 hover:border-slate-400 rounded-xl text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Add Another Card</span>
            </button>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              Save Deck
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
