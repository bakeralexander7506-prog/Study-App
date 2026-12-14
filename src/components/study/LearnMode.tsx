import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { Deck, Flashcard } from '../../types/study';
import { buildMcqOptions, evaluateWrittenAnswer, shuffleArray } from '../../utils/answerMatch';

interface LearnModeProps {
  deck: Deck;
  initialCardIds?: string[];
  onRecordOutcome: (cardId: string, isCorrect: boolean) => void;
  onCompleteSession: (reviewedCount: number) => void;
  onExit: () => void;
}

interface LearnTask {
  card: Flashcard;
  stepType: 'mcq' | 'written';
  askFor: 'definition' | 'term';
  mcqChoices: string[];
  correctAnswer: string;
}

function buildRoundTasks(cards: Flashcard[], allCards: Flashcard[]): LearnTask[] {
  // Prioritize cards not yet mastered
  const prioritized = [
    ...shuffleArray(cards.filter((c) => c.mastery === 'new')),
    ...shuffleArray(cards.filter((c) => c.mastery === 'learning')),
    ...shuffleArray(cards.filter((c) => c.mastery === 'mastered')),
  ];

  const batch = prioritized.slice(0, 7);
  return batch.map((card) => {
    // Stage 1: MCQ if unseen/0 streak; Stage 2: Written recall if streak >= 1
    const stepType: 'mcq' | 'written' = card.correctStreak >= 1 ? 'written' : 'mcq';
    const askFor: 'definition' | 'term' = stepType === 'written' ? 'term' : 'definition';
    const { choices, correct } = buildMcqOptions(card, allCards, askFor);
    return {
      card,
      stepType,
      askFor,
      mcqChoices: choices,
      correctAnswer: correct,
    };
  });
}

export const LearnMode: React.FC<LearnModeProps> = ({
  deck,
  initialCardIds,
  onRecordOutcome,
  onCompleteSession,
  onExit,
}) => {
  const pool = useMemo(() => {
    if (initialCardIds && initialCardIds.length > 0) {
      const set = new Set(initialCardIds);
      const filtered = deck.cards.filter((c) => set.has(c.id));
      return filtered.length > 0 ? filtered : deck.cards;
    }
    return deck.cards;
  }, [deck.cards, initialCardIds]);

  const [roundNumber, setRoundNumber] = useState(1);
  const [tasks, setTasks] = useState<LearnTask[]>(() => buildRoundTasks(pool, deck.cards));
  const [taskIdx, setTaskIdx] = useState(0);
  const [roundReviewed, setRoundReviewed] = useState(0);
  const [roundCorrect, setRoundCorrect] = useState(0);
  const [roundComplete, setRoundComplete] = useState(false);

  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [writtenInput, setWrittenInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    userAnswer: string;
  } | null>(null);

  const currentTask = tasks[taskIdx];

  const handleMcqSelect = (choice: string) => {
    if (feedback || !currentTask) return;
    const isCorrect = choice === currentTask.correctAnswer;
    setSelectedChoice(choice);
    setFeedback({ isCorrect, userAnswer: choice });
    setRoundReviewed((n) => n + 1);
    onRecordOutcome(currentTask.card.id, isCorrect);

    if (isCorrect) {
      setRoundCorrect((n) => n + 1);
    } else {
      // Re-queue missed card later in this round
      setTasks((prev) => [
        ...prev,
        {
          ...currentTask,
          stepType: 'mcq',
        },
      ]);
    }
  };

  const handleWrittenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback || !currentTask || !writtenInput.trim()) return;
    const isCorrect = evaluateWrittenAnswer(writtenInput, currentTask.correctAnswer);
    setFeedback({ isCorrect, userAnswer: writtenInput.trim() });
    setRoundReviewed((n) => n + 1);
    onRecordOutcome(currentTask.card.id, isCorrect);

    if (isCorrect) {
      setRoundCorrect((n) => n + 1);
    } else {
      setTasks((prev) => [
        ...prev,
        {
          ...currentTask,
          stepType: 'written',
        },
      ]);
    }
  };

  const handleOverrideCorrect = () => {
    if (!feedback || feedback.isCorrect || !currentTask) return;
    setFeedback({ ...feedback, isCorrect: true });
    setRoundCorrect((n) => n + 1);
    onRecordOutcome(currentTask.card.id, true);
    // Remove the duplicate re-queued item at the tail if it was just appended
    setTasks((prev) => {
      const lastIdx = prev.map((t) => t.card.id).lastIndexOf(currentTask.card.id);
      if (lastIdx > taskIdx) {
        return prev.filter((_, idx) => idx !== lastIdx);
      }
      return prev;
    });
  };

  const handleNext = () => {
    setFeedback(null);
    setSelectedChoice(null);
    setWrittenInput('');
    setShowHint(false);

    if (taskIdx + 1 >= tasks.length) {
      setRoundComplete(true);
      onCompleteSession(roundReviewed);
    } else {
      setTaskIdx((i) => i + 1);
    }
  };

  const startNextRound = () => {
    const latestPool = deck.cards.filter((c) => pool.some((p) => p.id === c.id));
    setTasks(buildRoundTasks(latestPool, deck.cards));
    setTaskIdx(0);
    setRoundNumber((r) => r + 1);
    setRoundReviewed(0);
    setRoundCorrect(0);
    setRoundComplete(false);
    setFeedback(null);
    setSelectedChoice(null);
    setWrittenInput('');
    setShowHint(false);
  };

  const masteredCount = deck.cards.filter((c) => c.mastery === 'mastered').length;
  const deckMasteryPct = Math.round((masteredCount / Math.max(deck.cards.length, 1)) * 100);

  if (roundComplete) {
    const accuracy = roundReviewed > 0 ? Math.round((roundCorrect / roundReviewed) * 100) : 100;
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-medium text-blue-700">
              Learn Round {roundNumber} Complete
            </p>
            <h2 className="text-2xl font-bold text-slate-900">{deck.title}</h2>
          </div>

          <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Round Accuracy</p>
              <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
                {accuracy}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Deck Mastered</p>
              <p className="text-2xl font-bold text-emerald-700 font-mono-tabular mt-1">
                {masteredCount} / {deck.cards.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Overall Progress</p>
              <p className="text-2xl font-bold text-blue-700 font-mono-tabular mt-1">
                {deckMasteryPct}%
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${deckMasteryPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500">
              Cards reach Mastered status after 2 consecutive correct answers across Learn or Test
              sessions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={startNextRound}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              Continue to Round {roundNumber + 1}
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

  if (!currentTask) return null;

  const promptText =
    currentTask.askFor === 'definition'
      ? currentTask.card.term
      : currentTask.card.definition;
  const progressPct = Math.round(((taskIdx + (feedback ? 1 : 0)) / tasks.length) * 100);
  const wordCount = currentTask.correctAnswer.trim().split(/\s+/).length;
  const firstLetter = currentTask.correctAnswer.trim().slice(0, 1);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{deck.title}</span>
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-500 font-mono-tabular">
          <span>Round {roundNumber}</span>
          <span aria-hidden="true">·</span>
          <span>
            Question {taskIdx + 1} / {tasks.length}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-600 transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Question Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-medium">
            {currentTask.stepType === 'mcq'
              ? 'Multiple Choice · Pick the matching definition'
              : 'Written Recall · Type the matching term'}
          </span>
          {currentTask.card.sourceRef && <span>{currentTask.card.sourceRef}</span>}
        </div>

        <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 leading-snug">
          {promptText}
        </h2>

        {currentTask.stepType === 'mcq' ? (
          <div className="space-y-2.5">
            {currentTask.mcqChoices.map((choice, idx) => {
              const isSelected = selectedChoice === choice;
              const isCorrectOption = choice === currentTask.correctAnswer;
              let btnStyle =
                'bg-white border-slate-200 hover:border-blue-400 hover:bg-slate-50/70 text-slate-800';
              if (feedback) {
                if (isCorrectOption) {
                  btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                } else if (isSelected && !feedback.isCorrect) {
                  btnStyle = 'bg-red-50 border-red-400 text-red-950';
                } else {
                  btnStyle = 'bg-slate-50 border-slate-200 text-slate-400';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => handleMcqSelect(choice)}
                  className={`w-full text-left px-4 py-3.5 border rounded-xl text-sm leading-relaxed transition-colors flex items-start gap-3 ${
                    feedback ? 'cursor-default' : 'cursor-pointer'
                  } ${btnStyle}`}
                >
                  <span className="font-mono-tabular text-xs font-semibold text-slate-400 mt-0.5 shrink-0">
                    {idx + 1}.
                  </span>
                  <span className="flex-1">{choice}</span>
                  {feedback && isCorrectOption && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  {feedback && isSelected && !feedback.isCorrect && (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleWrittenSubmit} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-600">Your Answer</label>
                {!feedback && (
                  <button
                    type="button"
                    onClick={() => setShowHint((h) => !h)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
                  </button>
                )}
              </div>

              {showHint && !feedback && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  Starts with <strong className="font-mono-tabular">“{firstLetter}”</strong> ·{' '}
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </p>
              )}

              <input
                type="text"
                autoFocus
                disabled={Boolean(feedback)}
                value={writtenInput}
                onChange={(e) => setWrittenInput(e.target.value)}
                placeholder="Type the matching term..."
                className="w-full px-4 py-3 text-base text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600 disabled:opacity-75"
              />
            </div>

            {!feedback && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!writtenInput.trim()}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                >
                  Check Answer
                </button>
              </div>
            )}
          </form>
        )}

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`rounded-xl p-4 border space-y-3 ${
              feedback.isCorrect
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-red-50 border-red-200 text-red-950'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  {feedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Correct</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-red-600" />
                      <span>Not quite — we’ll bring this card back</span>
                    </>
                  )}
                </p>
                {!feedback.isCorrect && (
                  <p className="text-sm">
                    <span className="text-slate-600">Correct answer: </span>
                    <strong className="font-semibold">{currentTask.correctAnswer}</strong>
                  </p>
                )}
                {currentTask.card.explanation && (
                  <p className="text-xs text-slate-700 pt-1">{currentTask.card.explanation}</p>
                )}
              </div>

              {!feedback.isCorrect && currentTask.stepType === 'written' && (
                <button
                  type="button"
                  onClick={handleOverrideCorrect}
                  className="text-xs font-semibold text-slate-700 underline hover:text-slate-900 shrink-0 cursor-pointer"
                >
                  Override: I was right
                </button>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
