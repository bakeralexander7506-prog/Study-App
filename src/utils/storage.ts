import { Deck, Flashcard, MasteryStatus, StudyProfileStats } from '../types/study';
import { STARTER_DECKS } from '../data/starterDecks';

const DECKS_KEY = 'folio_study_decks_v1';
const STATS_KEY = 'folio_study_stats_v1';

export function loadDecks(): Deck[] {
  try {
    const raw = localStorage.getItem(DECKS_KEY);
    if (!raw) {
      localStorage.setItem(DECKS_KEY, JSON.stringify(STARTER_DECKS));
      return STARTER_DECKS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    return STARTER_DECKS;
  } catch {
    return STARTER_DECKS;
  }
}

export function saveDecks(decks: Deck[]): void {
  try {
    localStorage.setItem(DECKS_KEY, JSON.stringify(decks));
  } catch (err) {
    console.error('Failed to save decks to localStorage:', err);
  }
}

export function loadStats(): StudyProfileStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) {
      return {
        sessionsCompleted: 0,
        totalReviews: 0,
        lastStudyDate: null,
        streakDays: 0,
      };
    }
    return JSON.parse(raw);
  } catch {
    return {
      sessionsCompleted: 0,
      totalReviews: 0,
      lastStudyDate: null,
      streakDays: 0,
    };
  }
}

export function recordStudySession(reviewsCount: number): StudyProfileStats {
  const current = loadStats();
  const today = new Date().toISOString().slice(0, 10);
  let streakDays = current.streakDays || 0;

  if (!current.lastStudyDate) {
    streakDays = 1;
  } else if (current.lastStudyDate !== today) {
    const prev = new Date(current.lastStudyDate);
    const curr = new Date(today);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    streakDays = diffDays === 1 ? streakDays + 1 : 1;
  }

  const next: StudyProfileStats = {
    sessionsCompleted: current.sessionsCompleted + 1,
    totalReviews: current.totalReviews + reviewsCount,
    lastStudyDate: today,
    streakDays,
  };
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function applyCardOutcome(
  card: Flashcard,
  isCorrect: boolean,
  targetMastery?: MasteryStatus
): Flashcard {
  const now = new Date().toISOString();
  if (targetMastery) {
    return {
      ...card,
      mastery: targetMastery,
      correctStreak: targetMastery === 'mastered' ? Math.max(card.correctStreak + 1, 2) : isCorrect ? card.correctStreak + 1 : 0,
      timesSeen: card.timesSeen + 1,
      timesMissed: isCorrect ? card.timesMissed : card.timesMissed + 1,
      lastStudiedAt: now,
    };
  }

  if (isCorrect) {
    const nextStreak = card.correctStreak + 1;
    const nextMastery: MasteryStatus = nextStreak >= 2 ? 'mastered' : 'learning';
    return {
      ...card,
      mastery: nextMastery,
      correctStreak: nextStreak,
      timesSeen: card.timesSeen + 1,
      lastStudiedAt: now,
    };
  } else {
    return {
      ...card,
      mastery: 'learning',
      correctStreak: 0,
      timesSeen: card.timesSeen + 1,
      timesMissed: card.timesMissed + 1,
      lastStudiedAt: now,
    };
  }
}

export function createCardId(): string {
  return `card-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDeckId(): string {
  return `deck-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
