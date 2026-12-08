import { useEffect, useMemo, useState } from 'react';
import { Header } from './components/Header';
import { PlayerPicker } from './components/PlayerPicker';
import { useClubData } from './hooks/useClubData';
import { getSelectedPlayerId, isAdminUnlocked, setSelectedPlayerId } from './lib/localPrefs';
import { AdminPage } from './pages/AdminPage';
import { EventsPage } from './pages/EventsPage';

type Route = 'events' | 'admin';
const parseRoute = (): Route => (window.location.hash.startsWith('#/admin') ? 'admin' : 'events');

export default function App() {
  const data = useClubData();
  const [route, setRoute] = useState<Route>(parseRoute);
  const [playerId, setPlayerId] = useState<string | null>(getSelectedPlayerId);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [admin, setAdmin] = useState(isAdminUnlocked);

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

  const selectPlayer = (id: string | null) => {
    setSelectedPlayerId(id);
    setPlayerId(id);
  };

  return (
    <div className="min-h-screen">
      <Header route={route} currentPlayer={currentPlayer} onPickPlayer={() => setPickerOpen(true)} />
      {route === 'admin' ? (
        <AdminPage data={data} unlocked={admin} onUnlock={setAdmin} />
      ) : (
        <EventsPage data={data} currentPlayer={currentPlayer} isAdmin={admin} onNeedPlayer={() => setPickerOpen(true)} />
      )}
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
