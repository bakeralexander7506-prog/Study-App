import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Edit3,
  Flame,
  Grid2X2,
  Loader2,
  Plus,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { AppView, Deck, Flashcard, StudyMode } from '../types/study';
import { createCardId } from '../utils/storage';

interface DeckDetailViewProps {
  deck: Deck;
  onBack: () => void;
  onNavigate: (view: AppView) => void;
  onUpdateDeck: (updated: Deck) => void;
}

export const DeckDetailView: React.FC<DeckDetailViewProps> = ({
  deck,
  onBack,
  onNavigate,
  onUpdateDeck,
}) => {
  const [filter, setFilter] = useState<'all' | 'review' | 'starred' | 'mastered'>('all');
  const [showBrief, setShowBrief] = useState(true);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editTerm, setEditTerm] = useState('');
  const [editDef, setEditDef] = useState('');
  const [editExp, setEditExp] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTerm, setNewTerm] = useState('');
  const [newDef, setNewDef] = useState('');
  const [newExp, setNewExp] = useState('');

  const [showExpandAi, setShowExpandAi] = useState(false);
  const [extraNotes, setExtraNotes] = useState('');
  const [isExpanding, setIsExpanding] = useState(false);
  const [expandError, setExpandError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const counts = useMemo(() => {
    const mastered = deck.cards.filter((c) => c.mastery === 'mastered').length;
    const learning = deck.cards.filter((c) => c.mastery === 'learning').length;
    const unseen = deck.cards.filter((c) => c.mastery === 'new').length;
    const starred = deck.cards.filter((c) => c.starred).length;
    return { mastered, learning, unseen, starred, total: deck.cards.length };
  }, [deck.cards]);

  const visibleCards = useMemo(() => {
    return deck.cards.filter((c) => {
      if (filter === 'starred') return Boolean(c.starred);
      if (filter === 'mastered') return c.mastery === 'mastered';
      if (filter === 'review') return c.mastery !== 'mastered';
      return true;
    });
  }, [deck.cards, filter]);

  const startMode = (mode: StudyMode, onlyStarred = false) => {
    const cardIds = onlyStarred
      ? deck.cards.filter((c) => c.starred).map((c) => c.id)
      : undefined;
    onNavigate({ name: 'study', deckId: deck.id, mode, cardIds });
  };

  const toggleStar = (cardId: string) => {
    onUpdateDeck({
      ...deck,
      updatedAt: new Date().toISOString(),
      cards: deck.cards.map((c) => (c.id === cardId ? { ...c, starred: !c.starred } : c)),
    });
  };

  const beginEdit = (card: Flashcard) => {
    setEditingCardId(card.id);
    setEditTerm(card.term);
    setEditDef(card.definition);
    setEditExp(card.explanation || '');
  };

  const saveEdit = (cardId: string) => {
    if (!editTerm.trim() || !editDef.trim()) return;
    onUpdateDeck({
      ...deck,
      updatedAt: new Date().toISOString(),
      cards: deck.cards.map((c) =>
        c.id === cardId
          ? {
              ...c,
              term: editTerm.trim(),
              definition: editDef.trim(),
              explanation: editExp.trim() || undefined,
            }
          : c
      ),
    });
    setEditingCardId(null);
  };

  const deleteCard = (cardId: string) => {
    if (deck.cards.length <= 1) return;
    onUpdateDeck({
      ...deck,
      updatedAt: new Date().toISOString(),
      cards: deck.cards.filter((c) => c.id !== cardId),
    });
  };

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTerm.trim() || !newDef.trim()) return;
    const card: Flashcard = {
      id: createCardId(),
      term: newTerm.trim(),
      definition: newDef.trim(),
      explanation: newExp.trim() || undefined,
      mastery: 'new',
      correctStreak: 0,
      timesSeen: 0,
      timesMissed: 0,
    };
    onUpdateDeck({
      ...deck,
      updatedAt: new Date().toISOString(),
      cards: [...deck.cards, card],
    });
    setNewTerm('');
    setNewDef('');
    setNewExp('');
    setShowAddForm(false);
  };

  const handleResetProgress = () => {
    onUpdateDeck({
      ...deck,
      updatedAt: new Date().toISOString(),
      cards: deck.cards.map((c) => ({
        ...c,
        mastery: 'new',
        correctStreak: 0,
        timesSeen: 0,
        timesMissed: 0,
      })),
    });
    setConfirmReset(false);
  };

  const handleExpandWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpandError(null);
    setIsExpanding(true);
    try {
      const res = await fetch('/api/generate-more-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deckTitle: deck.title,
          course: deck.course,
          existingTerms: deck.cards.map((c) => c.term),
          extraNotes: extraNotes.trim() || undefined,
          count: 6,
          focus: 'exam',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate more cards.');
      }
      const added: Flashcard[] = (data.cards || []).map(
        (c: {
          term: string;
          definition: string;
          explanation?: string;
          sourceRef?: string;
          distractors?: string[];
        }) => ({
          id: createCardId(),
          term: c.term,
          definition: c.definition,
          explanation: c.explanation,
          sourceRef: c.sourceRef,
          distractors: c.distractors,
          mastery: 'new',
          correctStreak: 0,
          timesSeen: 0,
          timesMissed: 0,
        })
      );

      onUpdateDeck({
        ...deck,
        updatedAt: new Date().toISOString(),
        cards: [...deck.cards, ...added],
      });
      setExtraNotes('');
      setShowExpandAi(false);
    } catch (err: unknown) {
      setExpandError(err instanceof Error ? err.message : 'Failed to expand deck.');
    } finally {
      setIsExpanding(false);
    }
  };

  const modeButtons: {
    mode: StudyMode;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
  }[] = [
    {
      mode: 'flashcards',
      label: 'Flashcards',
      subtitle: 'Classic 3D flip & sort',
      icon: <BookOpen className="w-5 h-5 text-blue-600" />,
    },
    {
      mode: 'learn',
      label: 'Learn',
      subtitle: 'Adaptive MC & recall',
      icon: <Brain className="w-5 h-5 text-blue-600" />,
    },
    {
      mode: 'test',
      label: 'Test',
      subtitle: 'Graded practice exam',
      icon: <ClipboardCheck className="w-5 h-5 text-emerald-600" />,
    },
    {
      mode: 'cram',
      label: 'Cram Sprint',
      subtitle: 'Timed weak-spot blitz',
      icon: <Flame className="w-5 h-5 text-amber-600" />,
    },
    {
      mode: 'match',
      label: 'Match',
      subtitle: deck.bestMatchSeconds ? `Best ${deck.bestMatchSeconds.toFixed(1)}s` : 'Timed pair grid',
      icon: <Grid2X2 className="w-5 h-5 text-slate-700" />,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Breadcrumb + Header */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Library</span>
        </button>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              {deck.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <span className="font-medium text-slate-700">{deck.course}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{counts.total} cards</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-emerald-700">
                {counts.mastered} mastered
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-amber-700">
                {counts.learning} learning
              </span>
              {deck.sourceFiles.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-xs">{deck.sourceFiles.join(', ')}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {counts.starred > 0 && (
              <button
                type="button"
                onClick={() => startMode('flashcards', true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                <span>Study Starred ({counts.starred})</span>
              </button>
            )}

            {confirmReset ? (
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2 py-1">
                <button
                  type="button"
                  onClick={handleResetProgress}
                  className="px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 rounded cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 text-xs text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:border-slate-300 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Mastery</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5 Study Mode Launcher */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700">Choose a Study Mode</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {modeButtons.map((item) => (
            <button
              key={item.mode}
              type="button"
              onClick={() => startMode(item.mode)}
              className="bg-white border border-slate-200 hover:border-blue-500 hover:shadow-xs rounded-xl p-4 text-left transition-all cursor-pointer flex flex-col gap-2.5 group"
            >
              <div className="w-9 h-9 rounded-lg bg-slate-50 group-hover:bg-blue-50 flex items-center justify-center transition-colors">
                {item.icon}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{item.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Lecture Summary & Takeaways */}
      {(deck.summary || deck.keyTakeaways.length > 0) && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBrief((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <span className="text-sm font-semibold text-slate-900">
              Lecture Overview & Key Takeaways
            </span>
            {showBrief ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>
          {showBrief && (
            <div className="px-5 pb-5 pt-1 border-t border-slate-100 space-y-3">
              {deck.summary && (
                <p className="text-sm text-slate-600 leading-relaxed">{deck.summary}</p>
              )}
              {deck.keyTakeaways.length > 0 && (
                <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                  {deck.keyTakeaways.map((point, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {point}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* Card List & Management */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {[
              { id: 'all', label: `All (${counts.total})` },
              { id: 'review', label: `Needs Review (${counts.unseen + counts.learning})` },
              { id: 'starred', label: `Starred (${counts.starred})` },
              { id: 'mastered', label: `Mastered (${counts.mastered})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as typeof filter)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowExpandAi((v) => !v);
                setShowAddForm(false);
              }}
              className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Generate More Cards
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                setShowExpandAi(false);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Card</span>
            </button>
          </div>
        </div>

        {/* AI Expand Panel */}
        {showExpandAi && (
          <form
            onSubmit={handleExpandWithAi}
            className="bg-white border border-blue-200 rounded-xl p-5 space-y-3"
          >
            <p className="text-sm font-semibold text-slate-900">
              Generate 6 Deeper Exam Cards for This Deck
            </p>
            <textarea
              rows={3}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="Optional: paste extra lecture notes, missed quiz topics, or specific concepts to focus on..."
              className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
            {expandError && (
              <div className="flex items-center gap-2 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{expandError}</span>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowExpandAi(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isExpanding}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {isExpanding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isExpanding ? 'Generating...' : 'Add 6 Cards'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Manual Add Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddCard}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <p className="text-sm font-semibold text-slate-900">New Flashcard</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Term or question"
                value={newTerm}
                onChange={(e) => setNewTerm(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <input
                type="text"
                required
                placeholder="Definition or answer"
                value={newDef}
                onChange={(e) => setNewDef(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <input
              type="text"
              placeholder="Optional explanation or mnemonic"
              value={newExp}
              onChange={(e) => setNewExp(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Save Card
              </button>
            </div>
          </form>
        )}

        {/* Cards List */}
        <div className="space-y-3">
          {visibleCards.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No cards match this filter.
            </div>
          ) : (
            visibleCards.map((card, index) => {
              const isEditing = editingCardId === card.id;
              return (
                <div
                  key={card.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <textarea
                          rows={2}
                          value={editTerm}
                          onChange={(e) => setEditTerm(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                        />
                        <textarea
                          rows={2}
                          value={editDef}
                          onChange={(e) => setEditDef(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Explanation or memory hook"
                        value={editExp}
                        onChange={(e) => setEditExp(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingCardId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(card.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular font-medium text-slate-400">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              card.mastery === 'mastered'
                                ? 'text-emerald-700 font-medium'
                                : card.mastery === 'learning'
                                  ? 'text-amber-700 font-medium'
                                  : 'text-slate-500'
                            }
                          >
                            {card.mastery === 'mastered'
                              ? 'Mastered'
                              : card.mastery === 'learning'
                                ? 'Still Learning'
                                : 'Unseen'}
                          </span>
                          {card.sourceRef && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{card.sourceRef}</span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleStar(card.id)}
                            title={card.starred ? 'Unstar card' : 'Star tough card'}
                            className="p-1.5 rounded-md hover:bg-slate-100 cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                card.starred
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-slate-400 hover:text-slate-600'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => beginEdit(card)}
                            title="Edit card"
                            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {deck.cards.length > 1 && (
                            <button
                              type="button"
                              onClick={() => deleteCard(card.id)}
                              title="Delete card"
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-slate-100 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                        <div className="md:col-span-5 md:pr-4 md:border-r md:border-slate-100">
                          <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                            {card.term}
                          </p>
                        </div>
                        <div className="md:col-span-7 space-y-1.5">
                          <p className="text-sm text-slate-700 leading-relaxed">
                            {card.definition}
                          </p>
                          {card.explanation && (
                            <p className="text-xs text-slate-500 leading-relaxed">
                              Note: {card.explanation}
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
