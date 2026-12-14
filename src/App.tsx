import { useCallback, useEffect, useState } from 'react';
import { AppView, Deck, StudyMode, StudyProfileStats } from './types/study';
import {
  applyCardOutcome,
  loadDecks,
  loadStats,
  recordStudySession,
  saveDecks,
} from './utils/storage';
import { TopBar } from './components/TopBar';
import { LibraryView } from './components/LibraryView';
import { CreateDeckView } from './components/CreateDeckView';
import { DeckDetailView } from './components/DeckDetailView';
import { FlashcardsMode } from './components/study/FlashcardsMode';
import { LearnMode } from './components/study/LearnMode';
import { TestMode } from './components/study/TestMode';
import { CramSprintMode } from './components/study/CramSprintMode';
import { MatchMode } from './components/study/MatchMode';

export default function App() {
  const [decks, setDecks] = useState<Deck[]>(() => loadDecks());
  const [stats, setStats] = useState<StudyProfileStats>(() => loadStats());
  const [view, setView] = useState<AppView>({ name: 'library' });

  useEffect(() => {
    saveDecks(decks);
  }, [decks]);

  const handleSaveNewDeck = (newDeck: Deck) => {
    setDecks((prev) => [newDeck, ...prev]);
    setView({ name: 'deck', deckId: newDeck.id });
  };

  const handleUpdateDeck = useCallback((updated: Deck) => {
    setDecks((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  }, []);

  const handleDeleteDeck = useCallback((deckId: string) => {
    setDecks((prev) => prev.filter((d) => d.id !== deckId));
  }, []);

  const handleRecordOutcome = useCallback((deckId: string, cardId: string, isCorrect: boolean) => {
    setDecks((prev) =>
      prev.map((deck) => {
        if (deck.id !== deckId) return deck;
        return {
          ...deck,
          lastStudiedAt: new Date().toISOString(),
          cards: deck.cards.map((c) => (c.id === cardId ? applyCardOutcome(c, isCorrect) : c)),
        };
      })
    );
  }, []);

  const handleToggleStar = useCallback((deckId: string, cardId: string) => {
    setDecks((prev) =>
      prev.map((deck) => {
        if (deck.id !== deckId) return deck;
        return {
          ...deck,
          cards: deck.cards.map((c) => (c.id === cardId ? { ...c, starred: !c.starred } : c)),
        };
      })
    );
  }, []);

  const handleUpdateBestMatch = useCallback((deckId: string, seconds: number) => {
    setDecks((prev) =>
      prev.map((deck) => (deck.id === deckId ? { ...deck, bestMatchSeconds: seconds } : deck))
    );
  }, []);

  const handleCompleteSession = useCallback((reviewedCount: number) => {
    const nextStats = recordStudySession(reviewedCount);
    setStats(nextStats);
  }, []);

  const handleQuickLaunchMode = (mode: StudyMode) => {
    if (decks.length === 0) return;
    if (view.name === 'deck' || view.name === 'study') {
      setView({ name: 'study', deckId: view.deckId, mode });
      return;
    }
    // Launch on the most recently studied or first deck
    const targetDeck =
      [...decks].sort((a, b) =>
        (b.lastStudiedAt || b.updatedAt).localeCompare(a.lastStudiedAt || a.updatedAt)
      )[0] ?? decks[0];
    setView({ name: 'study', deckId: targetDeck.id, mode });
  };

  const activeDeck =
    view.name === 'deck' || view.name === 'study'
      ? decks.find((d) => d.id === view.deckId)
      : undefined;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        currentView={view}
        decks={decks}
        onNavigate={setView}
        onQuickLaunchMode={handleQuickLaunchMode}
      />

      <main className="flex-1">
        {view.name === 'library' && (
          <LibraryView
            decks={decks}
            stats={stats}
            onNavigate={setView}
            onDeleteDeck={handleDeleteDeck}
          />
        )}

        {view.name === 'create' && (
          <CreateDeckView
            onBack={() => setView({ name: 'library' })}
            onSaveDeck={handleSaveNewDeck}
          />
        )}

        {view.name === 'deck' && activeDeck && (
          <DeckDetailView
            deck={activeDeck}
            onBack={() => setView({ name: 'library' })}
            onNavigate={setView}
            onUpdateDeck={handleUpdateDeck}
          />
        )}

        {view.name === 'study' && activeDeck && (
          <>
            {view.mode === 'flashcards' && (
              <FlashcardsMode
                deck={activeDeck}
                initialCardIds={view.cardIds}
                onRecordOutcome={(cardId, ok) => handleRecordOutcome(activeDeck.id, cardId, ok)}
                onToggleStar={(cardId) => handleToggleStar(activeDeck.id, cardId)}
                onCompleteSession={handleCompleteSession}
                onExit={() => setView({ name: 'deck', deckId: activeDeck.id })}
              />
            )}

            {view.mode === 'learn' && (
              <LearnMode
                deck={activeDeck}
                initialCardIds={view.cardIds}
                onRecordOutcome={(cardId, ok) => handleRecordOutcome(activeDeck.id, cardId, ok)}
                onCompleteSession={handleCompleteSession}
                onExit={() => setView({ name: 'deck', deckId: activeDeck.id })}
              />
            )}

            {view.mode === 'test' && (
              <TestMode
                deck={activeDeck}
                onRecordOutcome={(cardId, ok) => handleRecordOutcome(activeDeck.id, cardId, ok)}
                onCompleteSession={handleCompleteSession}
                onDrillMissedInLearn={(cardIds) =>
                  setView({ name: 'study', deckId: activeDeck.id, mode: 'learn', cardIds })
                }
                onExit={() => setView({ name: 'deck', deckId: activeDeck.id })}
              />
            )}

            {view.mode === 'cram' && (
              <CramSprintMode
                deck={activeDeck}
                onRecordOutcome={(cardId, ok) => handleRecordOutcome(activeDeck.id, cardId, ok)}
                onCompleteSession={handleCompleteSession}
                onExit={() => setView({ name: 'deck', deckId: activeDeck.id })}
              />
            )}

            {view.mode === 'match' && (
              <MatchMode
                deck={activeDeck}
                onUpdateBestTime={(sec) => handleUpdateBestMatch(activeDeck.id, sec)}
                onCompleteSession={handleCompleteSession}
                onExit={() => setView({ name: 'deck', deckId: activeDeck.id })}
              />
            )}
          </>
        )}

        {(view.name === 'deck' || view.name === 'study') && !activeDeck && (
          <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">Deck not found</h2>
            <button
              type="button"
              onClick={() => setView({ name: 'library' })}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg cursor-pointer"
            >
              Return to Library
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
