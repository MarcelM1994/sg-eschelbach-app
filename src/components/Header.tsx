import { Settings, UserRound, CalendarDays } from 'lucide-react';
import { config, isDemoMode } from '../config';
import type { Player } from '../lib/types';

interface Props {
  route: 'events' | 'admin';
  currentPlayer: Player | null;
  onPickPlayer: () => void;
}

export function Header({ route, currentPlayer, onPickPlayer }: Props) {
  return (
    <header className="sticky top-0 z-30 bg-club-700 text-white shadow-md pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
        <a href="#/" className="flex min-w-0 items-center gap-2.5">
          <img src="/icons/icon.svg" alt="" className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-base font-bold"><span className="sm:hidden">{config.clubShortName}</span><span className="hidden sm:inline">{config.clubName}</span></div>
            <div className="text-xs text-club-100">
              Teamplaner{isDemoMode && <span className="ml-1 rounded bg-amber-400 px-1 text-[10px] font-bold text-slate-900">DEMO</span>}
            </div>
          </div>
        </a>
        <div className="ml-auto flex items-center gap-1.5">
          {route === 'events' && (
            <button
              onClick={onPickPlayer}
              className="flex max-w-[9.5rem] items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium hover:bg-white/25"
            >
              <UserRound size={16} className="shrink-0" />
              <span className="truncate">{currentPlayer ? currentPlayer.name.split(' ')[0] : 'Wer bist du?'}</span>
            </button>
          )}
          {route === 'events' ? (
            <a href="#/admin" className="rounded-full p-2 hover:bg-white/15" aria-label="Admin-Bereich">
              <Settings size={20} />
            </a>
          ) : (
            <a href="#/" className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium hover:bg-white/25">
              <CalendarDays size={16} /> Termine
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
