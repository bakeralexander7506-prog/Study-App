import { Flashcard } from '../types/study';

export function normalizeAnswer(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(a|an|the|is|are|of|to|in|that|which)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

/**
 * Evaluates a student's typed response against the expected answer.
 * Supports exact normalized match, close typo tolerance, or key-phrase overlap for longer definitions.
 */
export function evaluateWrittenAnswer(userInput: string, expected: string): boolean {
  const u = normalizeAnswer(userInput);
  const e = normalizeAnswer(expected);
  if (!u || !e) return false;
  if (u === e) return true;

  // Allow small typos on short terms
  const maxDist = e.length <= 6 ? 1 : e.length <= 14 ? 2 : Math.floor(e.length * 0.22);
  if (levenshtein(u, e) <= maxDist) return true;

  // If expected is a multi-word definition, check if user hit >= 65% of meaningful words (length >= 3)
  const expectedTokens = e.split(' ').filter((w) => w.length >= 3);
  const userTokens = new Set(u.split(' ').filter((w) => w.length >= 3));
  if (expectedTokens.length >= 3 && userTokens.size >= 2) {
    let matches = 0;
    for (const token of expectedTokens) {
      if (userTokens.has(token)) {
        matches++;
      } else {
        for (const ut of userTokens) {
          if (ut.length >= 4 && levenshtein(ut, token) <= 1) {
            matches++;
            break;
          }
        }
      }
    }
    if (matches / expectedTokens.length >= 0.65) {
      return true;
    }
  }

  return false;
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds 4 multiple-choice options for a target card.
 * When asking for the definition (prompt = term), uses card.distractors first, then other cards' definitions.
 * When asking for the term (prompt = definition), samples other cards' terms.
 */
export function buildMcqOptions(
  target: Flashcard,
  allCards: Flashcard[],
  askFor: 'definition' | 'term' = 'definition'
): { choices: string[]; correct: string } {
  if (askFor === 'definition') {
    const correct = target.definition;
    const pool: string[] = [];

    if (target.distractors && target.distractors.length > 0) {
      for (const d of target.distractors) {
        if (d.trim() && d.trim().toLowerCase() !== correct.trim().toLowerCase()) {
          pool.push(d.trim());
        }
      }
    }

    const otherDefs = shuffleArray(
      allCards
        .filter((c) => c.id !== target.id)
        .map((c) => c.definition.trim())
        .filter((def) => def && def.toLowerCase() !== correct.trim().toLowerCase())
    );

    for (const def of otherDefs) {
      if (pool.length >= 3) break;
      if (!pool.includes(def)) pool.push(def);
    }

    const choices = shuffleArray([correct, ...pool.slice(0, 3)]);
    return { choices, correct };
  } else {
    const correct = target.term;
    const otherTerms = shuffleArray(
      allCards
        .filter((c) => c.id !== target.id)
        .map((c) => c.term.trim())
        .filter((t) => t && t.toLowerCase() !== correct.trim().toLowerCase())
    );
    const choices = shuffleArray([correct, ...otherTerms.slice(0, 3)]);
    return { choices, correct };
  }
}
