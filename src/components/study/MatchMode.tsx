import React, { useEffect, useState } from 'react';
import { ArrowLeft, RotateCcw, Timer, Trophy } from 'lucide-react';
import { Deck } from '../../types/study';
import { shuffleArray } from '../../utils/answerMatch';

interface MatchModeProps {
  deck: Deck;
  onUpdateBestTime: (seconds: number) => void;
  onCompleteSession: (reviewedCount: number) => void;
  onExit: () => void;
}

interface MatchTile {
  uid: string;
  cardId: string;
  kind: 'term' | 'definition';
  text: string;
}

function createBoard(deck: Deck): MatchTile[] {
  const chosen = shuffleArray(deck.cards).slice(0, Math.min(6, deck.cards.length));
  const tiles: MatchTile[] = [];
  for (const c of chosen) {
    tiles.push({
      uid: `${c.id}-term`,
      cardId: c.id,
      kind: 'term',
      text: c.term,
    });
    tiles.push({
      uid: `${c.id}-def`,
      cardId: c.id,
      kind: 'definition',
      text: c.definition,
    });
  }
  return shuffleArray(tiles);
}

export const MatchMode: React.FC<MatchModeProps> = ({
  deck,
  onUpdateBestTime,
  onCompleteSession,
  onExit,
}) => {
  const [tiles, setTiles] = useState<MatchTile[]>(() => createBoard(deck));
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [matchedCardIds, setMatchedCardIds] = useState<string[]>([]);
  const [wrongPairUids, setWrongPairUids] = useState<[string, string] | null>(null);
  const [penaltySec, setPenaltySec] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [finished, setFinished] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const pairCount = Math.min(6, deck.cards.length);

  useEffect(() => {
    if (finished) return;
    const start = Date.now();
    const interval = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 100);
    return () => window.clearInterval(interval);
  }, [finished, tiles]);

  const totalSeconds = elapsedMs / 1000 + penaltySec;

  const handleTileClick = (tile: MatchTile) => {
    if (finished || wrongPairUids || matchedCardIds.includes(tile.cardId)) return;

    if (!selectedUid) {
      setSelectedUid(tile.uid);
      return;
    }

    if (selectedUid === tile.uid) {
      setSelectedUid(null);
      return;
    }

    const firstTile = tiles.find((t) => t.uid === selectedUid);
    if (!firstTile) return;

    if (firstTile.cardId === tile.cardId && firstTile.kind !== tile.kind) {
      // Match!
      const nextMatched = [...matchedCardIds, tile.cardId];
      setMatchedCardIds(nextMatched);
      setSelectedUid(null);

      if (nextMatched.length >= pairCount) {
        const finalSec = Number((elapsedMs / 1000 + penaltySec).toFixed(1));
        setFinished(true);
        onCompleteSession(pairCount);
        if (!deck.bestMatchSeconds || finalSec < deck.bestMatchSeconds) {
          setIsNewRecord(true);
          onUpdateBestTime(finalSec);
        }
      }
    } else {
      // Mismatch penalty
      setWrongPairUids([firstTile.uid, tile.uid]);
      setPenaltySec((p) => p + 1.5);
      setSelectedUid(null);
      window.setTimeout(() => {
        setWrongPairUids(null);
      }, 420);
    }
  };

  const resetGame = () => {
    setTiles(createBoard(deck));
    setSelectedUid(null);
    setMatchedCardIds([]);
    setWrongPairUids(null);
    setPenaltySec(0);
    setElapsedMs(0);
    setFinished(false);
    setIsNewRecord(false);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{deck.title}</span>
        </button>

        <div className="flex items-center gap-4 text-sm font-mono-tabular">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            <Timer className="w-4 h-4 text-blue-600" />
            <span>{totalSeconds.toFixed(1)}s</span>
          </span>
          {penaltySec > 0 && (
            <span className="text-xs text-red-600">+{penaltySec.toFixed(1)}s penalty</span>
          )}
          {deck.bestMatchSeconds && (
            <span className="text-xs text-slate-500">
              Best: {deck.bestMatchSeconds.toFixed(1)}s
            </span>
          )}
        </div>
      </div>

      {finished ? (
        <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-5">
          <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Trophy className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              {isNewRecord ? 'New Personal Best' : 'Match Round Cleared'}
            </p>
            <p className="text-4xl font-bold text-slate-900 font-mono-tabular">
              {totalSeconds.toFixed(1)}s
            </p>
            {penaltySec > 0 && (
              <p className="text-xs text-slate-500">
                Includes {penaltySec.toFixed(1)}s mismatch penalty
              </p>
            )}
          </div>

          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={resetGame}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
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
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pair each term with its matching definition as quickly as possible.</span>
            <span className="font-mono-tabular">
              {matchedCardIds.length} / {pairCount} pairs
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {tiles.map((tile) => {
              const isMatched = matchedCardIds.includes(tile.cardId);
              const isSelected = selectedUid === tile.uid;
              const isWrong =
                wrongPairUids !== null &&
                (wrongPairUids[0] === tile.uid || wrongPairUids[1] === tile.uid);

              if (isMatched) {
                return (
                  <div
                    key={tile.uid}
                    aria-hidden="true"
                    className="min-h-[120px] rounded-xl border border-dashed border-slate-200 bg-slate-50/40 opacity-30"
                  />
                );
              }

              return (
                <button
                  key={tile.uid}
                  type="button"
                  onClick={() => handleTileClick(tile)}
                  className={`min-h-[120px] p-4 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    isWrong
                      ? 'animate-shake bg-red-50 border-red-400 text-red-950'
                      : isSelected
                        ? 'bg-blue-50 border-blue-600 text-blue-950 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                  }`}
                >
                  <span className="text-[11px] font-medium text-slate-400">
                    {tile.kind === 'term' ? 'Term' : 'Definition'}
                  </span>
                  <span
                    className={`my-auto py-2 leading-snug ${
                      tile.kind === 'term'
                        ? 'text-sm font-semibold text-slate-900'
                        : 'text-xs text-slate-700'
                    }`}
                  >
                    {tile.text}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
