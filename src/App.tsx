import { useEffect, useMemo, useState } from 'react';
import { BottomNav, type Route } from './components/BottomNav';
import { FineBanner } from './components/FineBanner';
import { Header } from './components/Header';
import { PlayerPicker } from './components/PlayerPicker';
import { useClubData } from './hooks/useClubData';
import { useKasse } from './hooks/useKasse';
import { getSelectedPlayerId, isAdminUnlocked, setSelectedPlayerId } from './lib/localPrefs';
import { AdminPage } from './pages/AdminPage';
import { EventsPage } from './pages/EventsPage';
import { FinesPage } from './pages/FinesPage';
import { StatsPage } from './pages/StatsPage';

const parseRoute = (): Route => {
  const h = window.location.hash;
  if (h.startsWith('#/admin')) return 'admin';
  if (h.startsWith('#/strafen')) return 'fines';
  if (h.startsWith('#/statistik')) return 'stats';
  return 'events';
};

const SEEN_KEY = 'sge-fines-seen';

export default function App() {
  const data = useClubData();
  const kasse = useKasse();
  const [route, setRoute] = useState<Route>(parseRoute);
  const [playerId, setPlayerId] = useState<string | null>(getSelectedPlayerId);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [admin, setAdmin] = useState(isAdminUnlocked);
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN_KEY) ?? '');

  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const currentPlayer = useMemo(
    () => data.players.find((p) => p.id === playerId && p.is_active) ?? null,
    [data.players, playerId],
  );

  const myOpenFines = useMemo(
    () => (currentPlayer ? kasse.fines.filter((f) => f.player_id === currentPlayer.id && f.status === 'OPEN') : []),
    [kasse.fines, currentPlayer],
  );
  const newFines = myOpenFines.filter((f) => f.created_at > seen);

  // Strafen gelten als gesehen, sobald der Spieler die Strafen-Seite öffnet
  useEffect(() => {
    if (route === 'fines' && newFines.length) {
      const latest = newFines.map((f) => f.created_at).sort().reverse()[0];
      localStorage.setItem(SEEN_KEY, latest);
      setSeen(latest);
    }
  }, [route, newFines]);

  // App-Icon-Badge (installierte PWA)
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (!nav.setAppBadge) return;
    void (myOpenFines.length ? nav.setAppBadge(myOpenFines.length) : nav.clearAppBadge?.())?.catch(() => {});
  }, [myOpenFines.length]);

  const selectPlayer = (id: string | null) => {
    setSelectedPlayerId(id);
    setPlayerId(id);
  };

  return (
    <div className="min-h-screen">
      <Header route={route} currentPlayer={currentPlayer} onPickPlayer={() => setPickerOpen(true)} />
      {route === 'admin' ? (
        <AdminPage data={data} unlocked={admin} onUnlock={setAdmin} />
      ) : route === 'fines' ? (
        <FinesPage kasse={kasse} players={data.players} currentPlayer={currentPlayer} isAdmin={admin} onNeedPlayer={() => setPickerOpen(true)} />
      ) : route === 'stats' ? (
        <StatsPage players={data.players} currentPlayer={currentPlayer} version={data.attendances} />
      ) : (
        <EventsPage
          data={data}
          currentPlayer={currentPlayer}
          isAdmin={admin}
          onNeedPlayer={() => setPickerOpen(true)}
          banner={<FineBanner openFines={myOpenFines} newFines={newFines} />}
        />
      )}
      <BottomNav route={route} finesBadge={newFines.length || myOpenFines.length} />
      {pickerOpen && (
        <PlayerPicker
          players={data.players}
          selectedId={currentPlayer?.id ?? null}
          onSelect={selectPlayer}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
