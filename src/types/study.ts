export type StudyMode = 'flashcards' | 'learn' | 'test' | 'cram' | 'match';

export type MasteryStatus = 'new' | 'learning' | 'mastered';

export interface Flashcard {
  id: string;
  term: string;
  definition: string;
  explanation?: string;
  sourceRef?: string;
  distractors?: string[];
  starred?: boolean;
  mastery: MasteryStatus;
  correctStreak: number;
  timesSeen: number;
  timesMissed: number;
  lastStudiedAt?: string;
}

export interface Deck {
  id: string;
  title: string;
  course: string;
  summary: string;
  keyTakeaways: string[];
  sourceFiles: string[];
  cards: Flashcard[];
  createdAt: string;
  updatedAt: string;
  lastStudiedAt?: string;
  bestMatchSeconds?: number;
  isStarter?: boolean;
}

export interface StudyProfileStats {
  sessionsCompleted: number;
  totalReviews: number;
  lastStudyDate: string | null;
  streakDays: number;
}

export type AppView =
  | { name: 'library' }
  | { name: 'create' }
  | { name: 'deck'; deckId: string }
  | { name: 'study'; deckId: string; mode: StudyMode; cardIds?: string[] };
