import React from 'react';
import { Plus } from 'lucide-react';
import { AppView, Deck, StudyMode } from '../types/study';

interface TopBarProps {
  currentView: AppView;
  decks: Deck[];
  onNavigate: (view: AppView) => void;
  onQuickLaunchMode: (mode: StudyMode) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentView,
  decks,
  onNavigate,
  onQuickLaunchMode,
}) => {
  const hasDecks = decks.length > 0;

  return (
    <header className="sticky top-0 z-30 bg-[#F8FAFC]/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate({ name: 'library' })}
          className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 rounded"
        >
          Folio
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'library' })}
            className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
              currentView.name === 'library'
                ? 'text-slate-900 border-blue-600'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Library
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'create' })}
            className={`py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 ${
              currentView.name === 'create'
                ? 'text-slate-900 border-blue-600'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Upload Slides
          </button>
          <button
            type="button"
            disabled={!hasDecks}
            onClick={() => onQuickLaunchMode('cram')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              currentView.name === 'study' && currentView.mode === 'cram'
                ? 'text-slate-900 border-blue-600'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            } ${!hasDecks ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            Quick Cram
          </button>
          <button
            type="button"
            disabled={!hasDecks}
            onClick={() => onQuickLaunchMode('test')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              currentView.name === 'study' && currentView.mode === 'test'
                ? 'text-slate-900 border-blue-600'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            } ${!hasDecks ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            Practice Test
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'create' })}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Plus className="w-4 h-4" />
            <span>Upload Lecture</span>
          </button>
        </div>
      </div>
    </header>
  );
};
