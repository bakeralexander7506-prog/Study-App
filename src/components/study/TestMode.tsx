import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, ClipboardCheck, RotateCcw, XCircle } from 'lucide-react';
import { Deck, Flashcard } from '../../types/study';
import { buildMcqOptions, evaluateWrittenAnswer, shuffleArray } from '../../utils/answerMatch';

interface TestModeProps {
  deck: Deck;
  onRecordOutcome: (cardId: string, isCorrect: boolean) => void;
  onCompleteSession: (reviewedCount: number) => void;
  onDrillMissedInLearn: (cardIds: string[]) => void;
  onExit: () => void;
}

type QuestionType = 'mcq' | 'tf' | 'written';

interface TestQuestion {
  id: string;
  card: Flashcard;
  type: QuestionType;
  prompt: string;
  subLabel: string;
  choices?: string[];
  tfStatement?: string;
  tfIsTrue?: boolean;
  expectedAnswer: string;
}

export const TestMode: React.FC<TestModeProps> = ({
  deck,
  onRecordOutcome,
  onCompleteSession,
  onDrillMissedInLearn,
  onExit,
}) => {
  const maxQ = deck.cards.length;
  const [questionCount, setQuestionCount] = useState<number>(Math.min(12, maxQ));
  const [enabledTypes, setEnabledTypes] = useState<Record<QuestionType, boolean>>({
    mcq: true,
    tf: true,
    written: true,
  });
  const [promptWith, setPromptWith] = useState<'term' | 'definition'>('term');

  const [started, setStarted] = useState(false);
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [startTimeMs, setStartTimeMs] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const toggleType = (type: QuestionType) => {
    setEnabledTypes((prev) => {
      const next = { ...prev, [type]: !prev[type] };
      if (!next.mcq && !next.tf && !next.written) return prev;
      return next;
    });
  };

  const generateTest = () => {
    const activeTypes = (Object.keys(enabledTypes) as QuestionType[]).filter(
      (t) => enabledTypes[t]
    );
    const selectedCards = shuffleArray(deck.cards).slice(0, Math.min(questionCount, deck.cards.length));

    const built: TestQuestion[] = selectedCards.map((card, i) => {
      const qType = activeTypes[i % activeTypes.length];

      if (qType === 'tf') {
        const makeTrue = Math.random() >= 0.5 || deck.cards.length < 2;
        const otherCards = deck.cards.filter((c) => c.id !== card.id);
        const decoyDef =
          card.distractors?.[0] ||
          otherCards[Math.floor(Math.random() * otherCards.length)]?.definition ||
          card.definition;

        const shownDef = makeTrue ? card.definition : decoyDef;
        return {
          id: `q-${card.id}-${i}`,
          card,
          type: 'tf',
          prompt: card.term,
          tfStatement: shownDef,
          tfIsTrue: makeTrue,
          subLabel: 'True or False',
          choices: ['True', 'False'],
          expectedAnswer: makeTrue ? 'True' : 'False',
        };
      }

      if (qType === 'written') {
        const askFor = promptWith === 'term' ? 'definition' : 'term';
        return {
          id: `q-${card.id}-${i}`,
          card,
          type: 'written',
          prompt: askFor === 'term' ? card.definition : card.term,
          subLabel: askFor === 'term' ? 'Written · Name the term' : 'Written · Explain the concept',
          expectedAnswer: askFor === 'term' ? card.term : card.definition,
        };
      }

      // Multiple Choice
      const askFor = promptWith === 'term' ? 'definition' : 'term';
      const { choices, correct } = buildMcqOptions(card, deck.cards, askFor);
      return {
        id: `q-${card.id}-${i}`,
        card,
        type: 'mcq',
        prompt: askFor === 'definition' ? card.term : card.definition,
        subLabel: 'Multiple Choice',
        choices,
        expectedAnswer: correct,
      };
    });

    setQuestions(built);
    setAnswers({});
    setSubmitted(false);
    setStartTimeMs(Date.now());
    setStarted(true);
  };

  const results = useMemo(() => {
    if (!submitted) return null;
    const items = questions.map((q) => {
      const userAns = (answers[q.id] ?? '').trim();
      let isCorrect = false;
      if (q.type === 'written') {
        isCorrect = evaluateWrittenAnswer(userAns, q.expectedAnswer);
      } else {
        isCorrect = userAns === q.expectedAnswer;
      }
      return { q, userAns, isCorrect };
    });
    const correctCount = items.filter((r) => r.isCorrect).length;
    const pct = items.length > 0 ? Math.round((correctCount / items.length) * 100) : 0;
    return { items, correctCount, pct };
  }, [submitted, questions, answers]);

  const handleSubmitTest = () => {
    const duration = Math.max(1, Math.round((Date.now() - startTimeMs) / 1000));
    setElapsedSec(duration);

    questions.forEach((q) => {
      const userAns = (answers[q.id] ?? '').trim();
      const isCorrect =
        q.type === 'written'
          ? evaluateWrittenAnswer(userAns, q.expectedAnswer)
          : userAns === q.expectedAnswer;
      onRecordOutcome(q.card.id, isCorrect);
    });

    onCompleteSession(questions.length);
    setSubmitted(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
            <h1 className="text-2xl font-bold text-slate-900">Configure Practice Test</h1>
            <p className="text-sm text-slate-600">
              Generate a custom exam from {deck.cards.length} cards in {deck.title}.
            </p>
          </div>

          <div className="space-y-5 pt-2 border-t border-slate-100">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-slate-800">Number of Questions</label>
                <span className="text-sm font-semibold font-mono-tabular text-blue-700">
                  {questionCount} / {maxQ}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={maxQ}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <div>
              <p className="text-sm font-medium text-slate-800 mb-2">Question Formats</p>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'mcq' as QuestionType, label: 'Multiple Choice' },
                  { id: 'tf' as QuestionType, label: 'True / False' },
                  { id: 'written' as QuestionType, label: 'Written Recall' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleType(item.id)}
                    className={`py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      enabledTypes[item.id]
                        ? 'bg-blue-50 border-blue-500 text-blue-800'
                        : 'bg-white border-slate-200 text-slate-500'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-slate-800 mb-2">Prompt Direction</p>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPromptWith('term')}
                  className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                    promptWith === 'term' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Show Term → Answer Definition
                </button>
                <button
                  type="button"
                  onClick={() => setPromptWith('definition')}
                  className={`py-2 text-xs font-semibold rounded-md cursor-pointer ${
                    promptWith === 'definition'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Show Definition → Name Term
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={generateTest}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Start Practice Test</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (submitted && results) {
    const missedIds = results.items.filter((i) => !i.isCorrect).map((i) => i.q.card.id);
    const letter =
      results.pct >= 90
        ? 'A'
        : results.pct >= 80
          ? 'B'
          : results.pct >= 70
            ? 'C'
            : results.pct >= 60
              ? 'D'
              : 'Review Needed';

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Test Results · {deck.title}</p>
              <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
                {results.correctCount} / {results.items.length} Correct ({results.pct}%)
              </h1>
            </div>
            <div className="text-left sm:text-right font-mono-tabular">
              <p className="text-2xl font-bold text-blue-700">{letter}</p>
              <p className="text-xs text-slate-500">Completed in {elapsedSec}s</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            {missedIds.length > 0 && (
              <button
                type="button"
                onClick={() => onDrillMissedInLearn(missedIds)}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Drill {missedIds.length} Missed Cards in Learn Mode
              </button>
            )}
            <button
              type="button"
              onClick={() => setStarted(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>New Practice Test</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Back to Deck
            </button>
          </div>
        </div>

        {/* Graded Question Review */}
        <div className="space-y-4">
          {results.items.map(({ q, userAns, isCorrect }, idx) => (
            <div
              key={q.id}
              className={`bg-white border rounded-xl p-5 space-y-3 ${
                isCorrect ? 'border-slate-200' : 'border-red-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono-tabular text-slate-500">
                  Question {String(idx + 1).padStart(2, '0')} · {q.subLabel}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    isCorrect ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {isCorrect ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Correct</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Incorrect</span>
                    </>
                  )}
                </span>
              </div>

              <p className="text-base font-semibold text-slate-900">{q.prompt}</p>
              {q.tfStatement && (
                <p className="text-sm text-slate-600 bg-slate-50 rounded-lg px-3.5 py-2.5">
                  Proposed match: {q.tfStatement}
                </p>
              )}

              <div className="text-sm space-y-1 pt-1">
                <p>
                  <span className="text-slate-500">Your answer: </span>
                  <span className={isCorrect ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                    {userAns || '(Left blank)'}
                  </span>
                </p>
                {!isCorrect && (
                  <p>
                    <span className="text-slate-500">Correct answer: </span>
                    <span className="text-slate-900 font-semibold">{q.expectedAnswer}</span>
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const answeredCount = Object.values(answers).filter((v) => v.trim().length > 0).length;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setStarted(false)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Test Setup</span>
        </button>
        <span className="text-xs font-mono-tabular text-slate-600">
          Answered {answeredCount} / {questions.length}
        </span>
      </div>

      <div className="space-y-5">
        {questions.map((q, idx) => (
          <div key={q.id} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-mono-tabular font-semibold">
                Question {String(idx + 1).padStart(2, '0')}
              </span>
              <span>{q.subLabel}</span>
            </div>

            <h3 className="text-lg font-semibold text-slate-900 leading-snug">{q.prompt}</h3>

            {q.type === 'tf' && q.tfStatement && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700 leading-relaxed">
                {q.tfStatement}
              </div>
            )}

            {q.choices ? (
              <div className="grid grid-cols-1 gap-2">
                {q.choices.map((choice, cIdx) => {
                  const active = answers[q.id] === choice;
                  return (
                    <button
                      key={cIdx}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: choice }))}
                      className={`text-left px-4 py-3 border rounded-xl text-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-50 border-blue-600 text-blue-950 font-medium'
                          : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
            ) : (
              <input
                type="text"
                value={answers[q.id] ?? ''}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="Type your answer..."
                className="w-full px-4 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600"
              />
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-4">
        <p className="text-xs text-slate-500 font-mono-tabular">
          {answeredCount} of {questions.length} questions answered
        </p>
        <button
          type="button"
          onClick={handleSubmitTest}
          className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
        >
          Submit & Grade Test
        </button>
      </div>
    </div>
  );
};
