import { useEffect, useMemo, useState } from 'react';
import { BottomNav, type Route } from './components/BottomNav';
import { FineBanner } from './components/FineBanner';
import { Header } from './components/Header';
import { PlayerPicker } from './components/PlayerPicker';
import { useAuth } from './components/AuthGate';
import { isDemoMode } from './config';
import { useClubData } from './hooks/useClubData';
import { useKasse } from './hooks/useKasse';
import { getSelectedPlayerId, isAdminUnlocked, setSelectedPlayerId } from './lib/localPrefs';
import { AdminPage } from './pages/AdminPage';
import { EventsPage } from './pages/EventsPage';
import { FinesPage } from './pages/FinesPage';
import { StatsPage } from './pages/StatsPage';
import { HomePage } from './pages/HomePage';
import { TablesPage } from './pages/TablesPage';
import { GoalAnalysisPage } from './pages/GoalAnalysisPage';
import { MorePage } from './pages/MorePage';
import { ProfilePage } from './pages/ProfilePage';
import { TeamPage } from './pages/TeamPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { useTables } from './hooks/useTables';
import { CalendarPage } from './pages/CalendarPage';
import { syncPushPlayer } from './lib/push';

const ROUTES: [string, Route][] = [
  ['#/admin', 'admin'], ['#/strafen', 'fines'], ['#/statistik', 'stats'], ['#/termine', 'events'],
  ['#/tabelle', 'tables'], ['#/mehr', 'more'], ['#/profil', 'profile'], ['#/team', 'team'], ['#/datenschutz', 'privacy'], ['#/kalender', 'calendar'], ['#/toranalyse', 'goals'],
];
const parseRoute = (): Route => ROUTES.find(([h]) => window.location.hash.startsWith(h))?.[1] ?? 'home';

const SEEN_KEY = 'sge-fines-seen';

export default function App() {
  const data = useClubData();
  const kasse = useKasse();
  const { tables, error: tablesError } = useTables();
  const [route, setRoute] = useState<Route>(parseRoute);
  const { player: authPlayer } = useAuth();
  // Mit Anmeldung: Spieler des Kontos. Nur im Demo-Modus wählt man seinen Namen aus der Liste.
  const [pickedId, setPickedId] = useState<string | null>(getSelectedPlayerId);
  const playerId = isDemoMode ? pickedId : authPlayer?.id ?? null;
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

  // Push-Abo dem angemeldeten Spieler zuordnen
  useEffect(() => {
    if (!isDemoMode && authPlayer) void syncPushPlayer(authPlayer.id);
  }, [authPlayer]);

  const openPicker = () => (isDemoMode ? setPickerOpen(true) : void data.reload());
  const fineBanner = <FineBanner openFines={myOpenFines} newFines={newFines} />;

  const selectPlayer = (id: string | null) => {
    setSelectedPlayerId(id);
    setPickedId(id);
    void syncPushPlayer(id);
  };

  return (
    <div className="min-h-screen">
      <Header route={route} currentPlayer={currentPlayer} onPickPlayer={() => (isDemoMode ? setPickerOpen(true) : (window.location.hash = '#/profil'))} />
      {route === 'admin' ? (
        <AdminPage data={data} unlocked={admin} onUnlock={setAdmin} />
      ) : route === 'fines' ? (
        <FinesPage kasse={kasse} players={data.players} events={data.events} attendances={data.attendances} currentPlayer={currentPlayer} isAdmin={admin} onNeedPlayer={openPicker} />
      ) : route === 'stats' ? (
        <StatsPage players={data.players} currentPlayer={currentPlayer} version={data.attendances} />
      ) : route === 'goals' ? (
        <GoalAnalysisPage events={data.events} />
      ) : route === 'tables' ? (
        <TablesPage tables={tables} error={tablesError} />
      ) : route === 'more' ? (
        <MorePage currentPlayer={currentPlayer} />
      ) : route === 'profile' ? (
        <ProfilePage data={data} currentPlayer={currentPlayer} onNeedPlayer={openPicker} />
      ) : route === 'team' ? (
        <TeamPage players={data.players} currentPlayer={currentPlayer} />
      ) : route === 'calendar' ? (
        <CalendarPage />
      ) : route === 'privacy' ? (
        <PrivacyPage />
      ) : route === 'events' ? (
        <EventsPage data={data} currentPlayer={currentPlayer} isAdmin={admin} onNeedPlayer={openPicker} banner={fineBanner} />
      ) : (
        <HomePage data={data} tables={tables} currentPlayer={currentPlayer} isAdmin={admin} onNeedPlayer={openPicker} banner={fineBanner} instagram={kasse.settings.instagram || undefined} />
      )}
      <BottomNav route={route} finesBadge={newFines.length || myOpenFines.length} />
      {isDemoMode && pickerOpen && (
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
