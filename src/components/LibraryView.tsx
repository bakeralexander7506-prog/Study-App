import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  ClipboardCheck,
  Flame,
  Grid2X2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { AppView, Deck, StudyMode, StudyProfileStats } from '../types/study';

interface LibraryViewProps {
  decks: Deck[];
  stats: StudyProfileStats;
  onNavigate: (view: AppView) => void;
  onDeleteDeck: (deckId: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  decks,
  stats,
  onNavigate,
  onDeleteDeck,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const courses = useMemo(() => {
    const unique = Array.from(new Set(decks.map((d) => d.course).filter(Boolean)));
    return ['All', ...unique];
  }, [decks]);

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return decks.filter((deck) => {
      const matchesCourse = courseFilter === 'All' || deck.course === courseFilter;
      if (!matchesCourse) return false;
      if (!q) return true;
      return (
        deck.title.toLowerCase().includes(q) ||
        deck.course.toLowerCase().includes(q) ||
        deck.summary.toLowerCase().includes(q) ||
        deck.cards.some(
          (c) => c.term.toLowerCase().includes(q) || c.definition.toLowerCase().includes(q)
        )
      );
    });
  }, [decks, searchQuery, courseFilter]);

  const totals = useMemo(() => {
    let totalCards = 0;
    let masteredCards = 0;
    for (const d of decks) {
      totalCards += d.cards.length;
      masteredCards += d.cards.filter((c) => c.mastery === 'mastered').length;
    }
    const masteryPct = totalCards > 0 ? Math.round((masteredCards / totalCards) * 100) : 0;
    return { totalCards, masteredCards, masteryPct };
  }, [decks]);

  const launchMode = (deckId: string, mode: StudyMode, e: React.MouseEvent) => {
    e.stopPropagation();
    onNavigate({ name: 'study', deckId, mode });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Studio Intro + Primary CTA */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Turn class slides and lectures into active recall decks
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Upload PowerPoint decks, PDFs, Word notes, or slide screenshots. Folio pulls out the
            exam-critical concepts so you can study with flashcards, adaptive Learn rounds, graded
            tests, or timed cram sprints.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'create' })}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Upload Slides or Notes</span>
          </button>
        </div>
      </section>

      {/* 4-column Summary Metric Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Study Sets</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {decks.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Flashcards</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {totals.totalCards}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Cards Mastered</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {totals.masteredCards}{' '}
            <span className="text-sm font-normal text-slate-500">({totals.masteryPct}%)</span>
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Study Sessions</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {stats.sessionsCompleted}{' '}
            {stats.streakDays > 0 && (
              <span className="text-sm font-normal text-slate-500">
                · {stats.streakDays}d streak
              </span>
            )}
          </p>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
          {courses.map((course) => (
            <button
              key={course}
              type="button"
              onClick={() => setCourseFilter(course)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                courseFilter === course
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {course}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search decks or concepts..."
            aria-label="Search decks or concepts"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
        </div>
      </section>

      {/* Deck Grid */}
      {filteredDecks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {decks.length === 0 ? 'No study decks yet' : 'No matching decks found'}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {decks.length === 0
              ? 'Upload your first lecture slideshow, PDF, or set of class notes to generate flashcards automatically.'
              : 'Try clearing your search query or switching back to All courses.'}
          </p>
          <div className="pt-2">
            {decks.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate({ name: 'create' })}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Upload First Lecture</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCourseFilter('All');
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredDecks.map((deck) => {
            const total = deck.cards.length;
            const mastered = deck.cards.filter((c) => c.mastery === 'mastered').length;
            const learning = deck.cards.filter((c) => c.mastery === 'learning').length;
            const masteredPct = total > 0 ? Math.round((mastered / total) * 100) : 0;
            const learningPct = total > 0 ? Math.round((learning / total) * 100) : 0;

            return (
              <article
                key={deck.id}
                onClick={() => onNavigate({ name: 'deck', deckId: deck.id })}
                className="group bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-6 flex flex-col justify-between gap-5 transition-colors cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-lg font-semibold text-slate-900 group-hover:text-blue-700 transition-colors truncate">
                        {deck.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">{deck.course}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{total} cards</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{masteredPct}% mastered</span>
                        {deck.isStarter && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Sample deck</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      className="shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {confirmDeleteId === deck.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteDeck(deck.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(deck.id)}
                          title="Delete deck"
                          aria-label={`Delete ${deck.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                    {deck.summary}
                  </p>

                  {/* Thin segmented mastery bar */}
                  <div className="space-y-1.5 pt-1">
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                      {masteredPct > 0 && (
                        <div
                          className="h-full bg-emerald-600 transition-all"
                          style={{ width: `${masteredPct}%` }}
                        />
                      )}
                      {learningPct > 0 && (
                        <div
                          className="h-full bg-amber-500 transition-all"
                          style={{ width: `${learningPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Study Launch Row */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={(e) => launchMode(deck.id, 'flashcards', e)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                      <span>Cards</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => launchMode(deck.id, 'learn', e)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Brain className="w-3.5 h-3.5 text-blue-600" />
                      <span>Learn</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => launchMode(deck.id, 'test', e)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => launchMode(deck.id, 'cram', e)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Flame className="w-3.5 h-3.5 text-amber-600" />
                      <span>Cram</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => launchMode(deck.id, 'match', e)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Grid2X2 className="w-3.5 h-3.5 text-slate-500" />
                      <span>Match</span>
                    </button>
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};
