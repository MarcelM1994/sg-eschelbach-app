import { CalendarDays, Home, Menu, Receipt, Trophy } from 'lucide-react';

export type Route =
  | 'home' | 'events' | 'tables' | 'fines' | 'more'
  | 'stats' | 'admin' | 'profile' | 'team' | 'privacy' | 'calendar' | 'goals';

const items: { route: Route; href: string; label: string; icon: React.ReactNode }[] = [
  { route: 'home', href: '#/', label: 'Start', icon: <Home size={22} /> },
  { route: 'events', href: '#/termine', label: 'Termine', icon: <CalendarDays size={22} /> },
  { route: 'tables', href: '#/tabelle', label: 'Tabelle', icon: <Trophy size={22} /> },
  { route: 'fines', href: '#/strafen', label: 'Strafen', icon: <Receipt size={22} /> },
  { route: 'more', href: '#/mehr', label: 'Mehr', icon: <Menu size={22} /> },
];

const MORE_ROUTES: Route[] = ['more', 'stats', 'admin', 'profile', 'team', 'privacy', 'calendar'];

export function BottomNav({ route, finesBadge }: { route: Route; finesBadge: number }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto grid max-w-3xl grid-cols-5">
        {items.map((it) => {
          const active = it.route === 'more' ? MORE_ROUTES.includes(route) : it.route === 'tables' ? route === 'tables' || route === 'goals' : route === it.route;
          return (
            <a
              key={it.route}
              href={it.href}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? 'text-club-600' : 'text-slate-500'}`}
            >
              {it.icon}
              {it.label}
              {it.route === 'fines' && finesBadge > 0 && (
                <span className="absolute left-1/2 top-1 ml-2 min-w-[18px] rounded-full bg-club-600 px-1 text-center text-[10px] font-bold leading-[18px] text-white">
                  {finesBadge}
                </span>
              )}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
