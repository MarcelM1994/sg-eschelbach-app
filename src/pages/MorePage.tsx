import { BarChart3, CalendarPlus, ChevronRight, Settings, ShieldCheck, Target, UserRound, Users } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import type { Player } from '../lib/types';

export function MorePage({ currentPlayer }: { currentPlayer: Player | null }) {
  const items = [
    { href: '#/profil', icon: currentPlayer ? <Avatar player={currentPlayer} size={36} /> : <Icon><UserRound size={18} /></Icon>, label: 'Mein Profil', sub: 'Foto, Geburtstag, Benachrichtigungen' },
    { href: '#/team', icon: <Icon><Users size={18} /></Icon>, label: 'Team', sub: 'Kader mit Fotos und Geburtstagen' },
    { href: '#/kalender', icon: <Icon><CalendarPlus size={18} /></Icon>, label: 'Kalender abonnieren', sub: 'Alle Termine im Handy-Kalender' },
    { href: '#/statistik', icon: <Icon><BarChart3 size={18} /></Icon>, label: 'Statistik', sub: 'Trainingsbeteiligung' },
    { href: '#/toranalyse', icon: <Icon><Target size={18} /></Icon>, label: 'Toranalyse', sub: 'Tore nach Spielminute, Gegnercheck' },
    { href: '#/admin', icon: <Icon><Settings size={18} /></Icon>, label: 'Trainer-Bereich', sub: 'Termine, Kader, Import, Social Media' },
    { href: '#/datenschutz', icon: <Icon><ShieldCheck size={18} /></Icon>, label: 'Datenschutz', sub: 'Welche Daten die App speichert' },
  ];
  return (
    <div className="mx-auto max-w-3xl px-4 pb-28 pt-4">
      <ul className="card divide-y divide-slate-100 !py-1">
        {items.map((it) => (
          <li key={it.href}>
            <a href={it.href} className="flex items-center gap-3 py-3">
              {it.icon}
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{it.label}</span>
                <span className="block text-xs text-slate-500">{it.sub}</span>
              </span>
              <ChevronRight size={18} className="text-slate-400" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Icon = ({ children }: { children: React.ReactNode }) => (
  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-club-100 text-club-700">{children}</span>
);
