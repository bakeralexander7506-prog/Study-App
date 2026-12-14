import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  HelpCircle,
  Loader2,
  RotateCw,
  Shuffle,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { Deck, Flashcard } from '../../types/study';
import { shuffleArray } from '../../utils/answerMatch';

interface FlashcardsModeProps {
  deck: Deck;
  initialCardIds?: string[];
  onRecordOutcome: (cardId: string, isCorrect: boolean) => void;
  onToggleStar: (cardId: string) => void;
  onCompleteSession: (reviewedCount: number) => void;
  onExit: () => void;
}

interface CardExplanation {
  simpleExplanation: string;
  mnemonic: string;
  examTip: string;
}

export const FlashcardsMode: React.FC<FlashcardsModeProps> = ({
  deck,
  initialCardIds,
  onRecordOutcome,
  onToggleStar,
  onCompleteSession,
  onExit,
}) => {
  const baseCards = useMemo(() => {
    if (initialCardIds && initialCardIds.length > 0) {
      const set = new Set(initialCardIds);
      const filtered = deck.cards.filter((c) => set.has(c.id));
      return filtered.length > 0 ? filtered : deck.cards;
    }
    return deck.cards;
  }, [deck.cards, initialCardIds]);

  const [queue, setQueue] = useState<Flashcard[]>(baseCards);
  const [index, setIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [frontSide, setFrontSide] = useState<'term' | 'definition'>('term');
  const [gotItIds, setGotItIds] = useState<string[]>([]);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  const [explanations, setExplanations] = useState<Record<string, CardExplanation>>({});
  const [loadingExplainId, setLoadingExplainId] = useState<string | null>(null);
  const [explainError, setExplainError] = useState<string | null>(null);

  // Sync star/mastery updates from parent deck without resetting queue order
  const currentCard = useMemo(() => {
    const qCard = queue[index];
    if (!qCard) return undefined;
    return deck.cards.find((c) => c.id === qCard.id) ?? qCard;
  }, [queue, index, deck.cards]);

  const advance = useCallback(() => {
    setIsFlipped(false);
    setExplainError(null);
    if (index + 1 >= queue.length) {
      setFinished(true);
      onCompleteSession(queue.length);
    } else {
      setIndex((i) => i + 1);
    }
  }, [index, queue.length, onCompleteSession]);

  const handleGrade = useCallback(
    (known: boolean) => {
      if (!currentCard || finished) return;
      onRecordOutcome(currentCard.id, known);
      if (known) {
        setGotItIds((prev) => (prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]));
        setMissedIds((prev) => prev.filter((id) => id !== currentCard.id));
      } else {
        setMissedIds((prev) => (prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]));
        setGotItIds((prev) => prev.filter((id) => id !== currentCard.id));
      }
      advance();
    },
    [currentCard, finished, onRecordOutcome, advance]
  );

  const handlePrev = useCallback(() => {
    if (index > 0) {
      setIsFlipped(false);
      setExplainError(null);
      setIndex((i) => i - 1);
    }
  }, [index]);

  const handleShuffle = () => {
    setQueue((prev) => shuffleArray(prev));
    setIndex(0);
    setIsFlipped(false);
    setFinished(false);
    setGotItIds([]);
    setMissedIds([]);
  };

  const handleSpeak = (text: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1;
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleExplainCard = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentCard || explanations[currentCard.id] || loadingExplainId) return;
    setLoadingExplainId(currentCard.id);
    setExplainError(null);
    try {
      const res = await fetch('/api/explain-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          term: currentCard.term,
          definition: currentCard.definition,
          deckTitle: deck.title,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not explain card.');
      setExplanations((prev) => ({ ...prev, [currentCard.id]: data }));
    } catch (err: unknown) {
      setExplainError(err instanceof Error ? err.message : 'Unable to fetch explanation.');
    } finally {
      setLoadingExplainId(null);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finished) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        advance();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === '1') {
        e.preventDefault();
        handleGrade(false);
      } else if (e.key === '2') {
        e.preventDefault();
        handleGrade(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, advance, handlePrev, handleGrade]);

  if (finished) {
    const missedCards = queue.filter((c) => missedIds.includes(c.id));
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-6 text-center">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">Flashcards Complete</p>
            <h2 className="text-2xl font-bold text-slate-900">{deck.title}</h2>
          </div>

          <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Got It</p>
              <p className="text-3xl font-bold text-emerald-700 font-mono-tabular mt-1">
                {gotItIds.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Still Learning</p>
              <p className="text-3xl font-bold text-amber-700 font-mono-tabular mt-1">
                {missedIds.length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {missedCards.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setQueue(missedCards);
                  setIndex(0);
                  setIsFlipped(false);
                  setGotItIds([]);
                  setMissedIds([]);
                  setFinished(false);
                }}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
              >
                Study {missedCards.length} Missed Cards Again
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setQueue(baseCards);
                setIndex(0);
                setIsFlipped(false);
                setGotItIds([]);
                setMissedIds([]);
                setFinished(false);
              }}
              className="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Restart Full Round
            </button>
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Back to Deck
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentCard) return null;

  const progressPct = Math.round(((index + 1) / queue.length) * 100);
  const frontText = frontSide === 'term' ? currentCard.term : currentCard.definition;
  const backText = frontSide === 'term' ? currentCard.definition : currentCard.term;
  const currentExplain = explanations[currentCard.id];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Mode Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{deck.title}</span>
        </button>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setFrontSide('term');
                setIsFlipped(false);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                frontSide === 'term' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Term First
            </button>
            <button
              type="button"
              onClick={() => {
                setFrontSide('definition');
                setIsFlipped(false);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                frontSide === 'definition' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Definition First
            </button>
          </div>

          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle</span>
          </button>
        </div>
      </div>

      {/* Progress Strip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-mono-tabular font-medium text-slate-700">
            Card {index + 1} / {queue.length}
          </span>
          <div className="flex items-center gap-3 font-mono-tabular">
            <span className="text-emerald-700">Got it: {gotItIds.length}</span>
            <span className="text-amber-700">Learning: {missedIds.length}</span>
          </div>
        </div>
        <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Tactile 3D Flip Card */}
      <div className="perspective-1200">
        <div
          onClick={() => setIsFlipped((f) => !f)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setIsFlipped((f) => !f);
          }}
          aria-label="Flashcard — click or press space to flip"
          className={`relative w-full min-h-[340px] sm:min-h-[380px] transition-transform duration-300 preserve-3d cursor-pointer ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
          style={{ transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
        >
          {/* Front Face */}
          <div className="absolute inset-0 backface-hidden bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 flex flex-col justify-between shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                {frontSide === 'term' ? 'Term' : 'Definition'}
                {currentCard.sourceRef ? ` · ${currentCard.sourceRef}` : ''}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => handleSpeak(frontText, e)}
                  title="Read aloud"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleStar(currentCard.id);
                  }}
                  title="Star card"
                  className="p-1.5 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  <Star
                    className={`w-4 h-4 ${
                      currentCard.starred
                        ? 'fill-amber-400 text-amber-500'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="my-auto py-6 text-center">
              <p
                className={`${
                  frontSide === 'term'
                    ? 'text-2xl sm:text-3xl font-semibold text-slate-900'
                    : 'text-lg sm:text-xl font-medium text-slate-800'
                } leading-snug [text-wrap:balance]`}
              >
                {frontText}
              </p>
            </div>

            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
              <RotateCw className="w-3.5 h-3.5" />
              <span>Click card or press Space to flip</span>
            </div>
          </div>

          {/* Back Face */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 bg-white border border-blue-200 rounded-2xl p-6 sm:p-10 flex flex-col justify-between shadow-xs overflow-y-auto">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium text-blue-700">
                {frontSide === 'term' ? 'Definition' : 'Term'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleExplainCard}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                >
                  {loadingExplainId === currentCard.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <HelpCircle className="w-3.5 h-3.5" />
                  )}
                  <span>Explain Simply</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleSpeak(backText, e)}
                  title="Read aloud"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="my-auto py-4 space-y-4 text-center">
              <p className="text-lg sm:text-xl font-medium text-slate-900 leading-relaxed">
                {backText}
              </p>

              {currentCard.explanation && (
                <p className="text-sm text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-4 py-2.5 max-w-xl mx-auto">
                  {currentCard.explanation}
                </p>
              )}

              {explainError && (
                <p className="text-xs text-red-600">{explainError}</p>
              )}

              {currentExplain && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="text-left bg-blue-50/60 border border-blue-100 rounded-xl p-4 space-y-1.5 text-xs text-slate-700 max-w-xl mx-auto"
                >
                  <p>
                    <strong className="text-slate-900">Intuition:</strong>{' '}
                    {currentExplain.simpleExplanation}
                  </p>
                  <p>
                    <strong className="text-slate-900">Memory hook:</strong>{' '}
                    {currentExplain.mnemonic}
                  </p>
                  <p>
                    <strong className="text-slate-900">Exam tip:</strong>{' '}
                    {currentExplain.examTip}
                  </p>
                </div>
              )}
            </div>

            <div className="text-center text-xs text-slate-400">
              Press 1 for Still Learning · Press 2 for Got It
            </div>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={handlePrev}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 disabled:opacity-40 rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            onClick={advance}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg cursor-pointer"
          >
            <span>Skip</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => handleGrade(false)}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Still Learning (1)</span>
          </button>
          <button
            type="button"
            onClick={() => handleGrade(true)}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Got It (2)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
