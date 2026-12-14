import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Flame, RotateCcw, Timer, X } from 'lucide-react';
import { Deck, Flashcard } from '../../types/study';
import { buildMcqOptions, shuffleArray } from '../../utils/answerMatch';

interface CramSprintModeProps {
  deck: Deck;
  onRecordOutcome: (cardId: string, isCorrect: boolean) => void;
  onCompleteSession: (reviewedCount: number) => void;
  onExit: () => void;
}

type CramDuration = 120 | 300 | 600 | 0; // 0 = untimed blitz

interface CramPrompt {
  card: Flashcard;
  style: 'mcq' | 'recall';
  choices: string[];
  correct: string;
}

function buildCramQueue(cards: Flashcard[], focusWeakFirst: boolean): CramPrompt[] {
  let ordered: Flashcard[];
  if (focusWeakFirst) {
    const starredOrMissed = shuffleArray(
      cards.filter((c) => c.starred || c.timesMissed > 0 || c.mastery === 'learning')
    );
    const unseen = shuffleArray(
      cards.filter((c) => !starredOrMissed.some((s) => s.id === c.id) && c.mastery === 'new')
    );
    const mastered = shuffleArray(
      cards.filter(
        (c) =>
          !starredOrMissed.some((s) => s.id === c.id) &&
          !unseen.some((u) => u.id === c.id)
      )
    );
    ordered = [...starredOrMissed, ...unseen, ...mastered];
  } else {
    ordered = shuffleArray(cards);
  }

  return ordered.map((card, i) => {
    const style: 'mcq' | 'recall' = i % 3 === 2 ? 'recall' : 'mcq';
    const { choices, correct } = buildMcqOptions(card, cards, 'definition');
    return { card, style, choices, correct };
  });
}

export const CramSprintMode: React.FC<CramSprintModeProps> = ({
  deck,
  onRecordOutcome,
  onCompleteSession,
  onExit,
}) => {
  const [durationSec, setDurationSec] = useState<CramDuration>(300);
  const [focusWeakFirst, setFocusWeakFirst] = useState(true);

  const [started, setStarted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const [prompts, setPrompts] = useState<CramPrompt[]>([]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [reviewedCount, setReviewedCount] = useState(0);
  const reviewedCountRef = React.useRef(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [weakSpotIds, setWeakSpotIds] = useState<string[]>([]);
  const [lastFeedback, setLastFeedback] = useState<{
    selected: string;
    isCorrect: boolean;
  } | null>(null);
  const [finished, setFinished] = useState(false);

  const finishSprint = useCallback(
    (count: number) => {
      setFinished(true);
      if (count > 0) onCompleteSession(count);
    },
    [onCompleteSession]
  );

  const startSprint = (customCards?: Flashcard[]) => {
    const sourceCards = customCards && customCards.length > 0 ? customCards : deck.cards;
    const queue = buildCramQueue(sourceCards, focusWeakFirst);
    setPrompts(queue);
    setIdx(0);
    setRevealed(false);
    setStreak(0);
    setBestStreak(0);
    setReviewedCount(0);
    reviewedCountRef.current = 0;
    setCorrectCount(0);
    setWeakSpotIds([]);
    setLastFeedback(null);
    setSecondsLeft(durationSec);
    setFinished(false);
    setStarted(true);
  };

  useEffect(() => {
    if (!started || finished || durationSec === 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          finishSprint(reviewedCountRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, finished, durationSec, finishSprint]);

  const currentPrompt = prompts[idx];

  const advanceNext = useCallback(
    (isCorrect: boolean, cardId: string) => {
      onRecordOutcome(cardId, isCorrect);
      const nextReviewed = reviewedCount + 1;
      reviewedCountRef.current = nextReviewed;
      setReviewedCount(nextReviewed);
      if (isCorrect) {
        setCorrectCount((c) => c + 1);
        setStreak((s) => {
          const ns = s + 1;
          setBestStreak((b) => Math.max(b, ns));
          return ns;
        });
      } else {
        setStreak(0);
        setWeakSpotIds((prev) => (prev.includes(cardId) ? prev : [...prev, cardId]));
      }

      if (idx + 1 >= prompts.length) {
        if (durationSec === 0) {
          finishSprint(nextReviewed);
        } else {
          // Loop reshuffled cards until timer expires
          const nextQueue = buildCramQueue(deck.cards, focusWeakFirst);
          setPrompts(nextQueue);
          setIdx(0);
          setRevealed(false);
          setLastFeedback(null);
        }
      } else {
        setIdx((i) => i + 1);
        setRevealed(false);
        setLastFeedback(null);
      }
    },
    [
      onRecordOutcome,
      reviewedCount,
      idx,
      prompts.length,
      durationSec,
      finishSprint,
      deck.cards,
      focusWeakFirst,
    ]
  );

  const handleMcqPick = (choice: string) => {
    if (!currentPrompt || lastFeedback) return;
    const isCorrect = choice === currentPrompt.correct;
    setLastFeedback({ selected: choice, isCorrect });
    window.setTimeout(() => {
      advanceNext(isCorrect, currentPrompt.card.id);
    }, isCorrect ? 380 : 1100);
  };

  const formatClock = (total: number) => {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const weakCards = useMemo(
    () => deck.cards.filter((c) => weakSpotIds.includes(c.id)),
    [deck.cards, weakSpotIds]
  );

  if (!started) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{deck.title}</span>
        </button>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-slate-900">Cram Sprint</h1>
            <p className="text-sm text-slate-600">
              High-tempo last-minute exam prep mixing rapid choice and active recall. Tracks weak
              spots so you can drill exactly what you missed before the test.
            </p>
          </div>

          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div>
              <p className="text-sm font-medium text-slate-800 mb-2">Sprint Timer</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { val: 120 as CramDuration, label: '2 Min Blitz' },
                  { val: 300 as CramDuration, label: '5 Min Cram' },
                  { val: 600 as CramDuration, label: '10 Min Deep' },
                  { val: 0 as CramDuration, label: 'Full Pass' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setDurationSec(opt.val)}
                    className={`py-2.5 px-3 text-xs font-semibold rounded-lg border cursor-pointer ${
                      durationSec === opt.val
                        ? 'bg-amber-50 border-amber-500 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-slate-800 mb-2">Card Priority</p>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setFocusWeakFirst(true)}
                  className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                    focusWeakFirst ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Weakest & Starred First
                </button>
                <button
                  type="button"
                  onClick={() => setFocusWeakFirst(false)}
                  className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                    !focusWeakFirst ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Shuffle All Cards
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => startSprint()}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors cursor-pointer"
            >
              <Flame className="w-4 h-4" />
              <span>Start Cram Sprint</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (finished) {
    const accuracy = reviewedCount > 0 ? Math.round((correctCount / reviewedCount) * 100) : 0;
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-medium text-amber-700">Cram Sprint Complete</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-0.5">{deck.title}</h1>
          </div>

          <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Cards Reviewed</p>
              <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
                {reviewedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Accuracy</p>
              <p className="text-2xl font-bold text-emerald-700 font-mono-tabular mt-1">
                {accuracy}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Best Streak</p>
              <p className="text-2xl font-bold text-amber-700 font-mono-tabular mt-1">
                {bestStreak}x
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {weakCards.length > 0 && (
              <button
                type="button"
                onClick={() => startSprint(weakCards)}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
              >
                Re-Cram {weakCards.length} Weak Spots Only
              </button>
            )}
            <button
              type="button"
              onClick={() => startSprint()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Run Another Sprint</span>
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

        {weakCards.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Weak Spots Flagged During Sprint ({weakCards.length})
            </h2>
            {weakCards.map((card) => (
              <div key={card.id} className="bg-white border border-amber-200 rounded-xl p-4 space-y-1">
                <p className="text-sm font-semibold text-slate-900">{card.term}</p>
                <p className="text-sm text-slate-600">{card.definition}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!currentPrompt) return null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Live Cram HUD */}
      <div className="flex items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl px-5 py-3">
        <button
          type="button"
          onClick={() => finishSprint(reviewedCount)}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          End Sprint
        </button>

        <div className="flex items-center gap-5 text-sm font-mono-tabular">
          {durationSec > 0 && (
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                secondsLeft <= 20 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              <Timer className="w-4 h-4" />
              <span>{formatClock(secondsLeft)}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
            <Flame className="w-4 h-4" />
            <span>{streak}x streak</span>
          </span>
          <span className="text-slate-500">Cleared: {reviewedCount}</span>
        </div>
      </div>

      {/* Prompt Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-medium">
            {currentPrompt.style === 'mcq' ? 'Rapid Choice' : 'Quick Recall Check'}
          </span>
          {currentPrompt.card.sourceRef && <span>{currentPrompt.card.sourceRef}</span>}
        </div>

        <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 leading-snug">
          {currentPrompt.card.term}
        </h2>

        {currentPrompt.style === 'mcq' ? (
          <div className="space-y-2.5">
            {currentPrompt.choices.map((choice, cIdx) => {
              let style = 'bg-white border-slate-200 hover:border-amber-400 text-slate-800';
              if (lastFeedback) {
                if (choice === currentPrompt.correct) {
                  style = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-medium';
                } else if (choice === lastFeedback.selected && !lastFeedback.isCorrect) {
                  style = 'bg-red-50 border-red-400 text-red-950';
                } else {
                  style = 'bg-slate-50 border-slate-200 text-slate-400';
                }
              }

              return (
                <button
                  key={cIdx}
                  type="button"
                  disabled={Boolean(lastFeedback)}
                  onClick={() => handleMcqPick(choice)}
                  className={`w-full text-left px-4 py-3.5 border rounded-xl text-sm leading-relaxed transition-colors cursor-pointer ${style}`}
                >
                  {choice}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-5">
            {!revealed ? (
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="w-full py-10 border border-dashed border-slate-300 hover:border-amber-400 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                Recall the answer in your head, then click to reveal
              </button>
            ) : (
              <div className="space-y-5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-2">
                  <p className="text-base text-slate-900 leading-relaxed">
                    {currentPrompt.card.definition}
                  </p>
                  {currentPrompt.card.explanation && (
                    <p className="text-xs text-slate-500">{currentPrompt.card.explanation}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => advanceNext(false, currentPrompt.card.id)}
                    className="inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold text-red-800 bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    <span>Missed It</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => advanceNext(true, currentPrompt.card.id)}
                    className="inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Nailed It</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
