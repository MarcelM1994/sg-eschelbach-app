/**
 * Datenzugriff. Mit gesetzten Supabase-Variablen geht alles an Supabase,
 * sonst wird ein localStorage-basierter Demo-Store verwendet.
 */
import { isDemoMode } from '../config';
import { createDemoData } from '../data/demoSeed';
import { SOCIAL_BUCKET, supabase } from './supabase';
import type {
  Attendance, AttendanceStatus, CashTransaction, ClubEvent, EventInput, Fine, FineCatalogItem, Player, SocialPost,
} from './types';

// ---------------------------------------------------------------------------
// Demo-Store
// ---------------------------------------------------------------------------
const DEMO_KEY = 'sge-demo-db-v1';
type DemoDb = ReturnType<typeof createDemoData> & {
  fineCatalog?: FineCatalogItem[];
  fines?: Fine[];
  cashTx?: CashTransaction[];
  settings?: Record<string, string>;
};

function loadDemo(): DemoDb {
  const raw = localStorage.getItem(DEMO_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as DemoDb;
    } catch {
      /* neu erzeugen */
    }
  }
  const db = createDemoData();
  localStorage.setItem(DEMO_KEY, JSON.stringify(db));
  return db;
}
function saveDemo(db: DemoDb) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(db));
  demoListeners.forEach((l) => l());
}
const demoListeners = new Set<() => void>();

export function resetDemoData() {
  localStorage.removeItem(DEMO_KEY);
  loadDemo();
  demoListeners.forEach((l) => l());
}

function sb() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert');
  return supabase;
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// ---------------------------------------------------------------------------
// Spieler
// ---------------------------------------------------------------------------
export async function fetchPlayers(): Promise<Player[]> {
  if (isDemoMode) return [...loadDemo().players].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return check(await sb().from('players').select('*').order('name'));
}

export async function savePlayer(p: Partial<Player> & Pick<Player, 'name' | 'role' | 'squads'>): Promise<Player> {
  if (isDemoMode) {
    const db = loadDemo();
    const existing = p.id ? db.players.find((x) => x.id === p.id) : undefined;
    const player: Player = existing
      ? { ...existing, ...p } as Player
      : { id: crypto.randomUUID(), is_active: true, created_at: new Date().toISOString(), ...p } as Player;
    db.players = existing ? db.players.map((x) => (x.id === player.id ? player : x)) : [...db.players, player];
    saveDemo(db);
    return player;
  }
  return check(await sb().from('players').upsert(p).select().single());
}

export async function deletePlayer(id: string): Promise<void> {
  if (isDemoMode) {
    const db = loadDemo();
    db.players = db.players.filter((p) => p.id !== id);
    db.attendances = db.attendances.filter((a) => a.player_id !== id);
    return saveDemo(db);
  }
  check(await sb().from('players').delete().eq('id', id));
}

// ---------------------------------------------------------------------------
// Termine
// ---------------------------------------------------------------------------
export async function fetchEvents(fromIso?: string): Promise<ClubEvent[]> {
  if (isDemoMode) {
    return loadDemo()
      .events.filter((e) => !fromIso || e.starts_at >= fromIso)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }
  let q = sb().from('events').select('*').order('starts_at');
  if (fromIso) q = q.gte('starts_at', fromIso);
  return check(await q);
}

export async function saveEvents(inputs: EventInput[]): Promise<ClubEvent[]> {
  if (isDemoMode) {
    const db = loadDemo();
    const saved: ClubEvent[] = [];
    for (const input of inputs) {
      const existing = input.id ? db.events.find((e) => e.id === input.id) : undefined;
      const ev: ClubEvent = existing
        ? { ...existing, ...input } as ClubEvent
        : { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() } as ClubEvent;
      db.events = existing ? db.events.map((e) => (e.id === ev.id ? ev : e)) : [...db.events, ev];
      saved.push(ev);
    }
    saveDemo(db);
    return saved;
  }
  const withId = inputs.filter((i) => i.id);
  const withoutId = inputs.filter((i) => !i.id).map(({ id: _id, ...rest }) => rest);
  const out: ClubEvent[] = [];
  if (withId.length) out.push(...check(await sb().from('events').upsert(withId).select()));
  if (withoutId.length) out.push(...check(await sb().from('events').insert(withoutId).select()));
  return out;
}

export async function deleteEvent(id: string): Promise<void> {
  if (isDemoMode) {
    const db = loadDemo();
    db.events = db.events.filter((e) => e.id !== id);
    db.attendances = db.attendances.filter((a) => a.event_id !== id);
    return saveDemo(db);
  }
  check(await sb().from('events').delete().eq('id', id));
}

/** Upsert anhand external_source_id (fussball.de-Sync). Gibt Anzahl neu/aktualisiert zurück. */
export async function upsertEventsByExternalId(
  rows: Omit<EventInput, 'id'>[],
): Promise<{ inserted: number; updated: number }> {
  const ids = rows.map((r) => r.external_source_id!).filter(Boolean);
  if (isDemoMode) {
    const db = loadDemo();
    let inserted = 0;
    let updated = 0;
    for (const row of rows) {
      const idx = db.events.findIndex((e) => e.external_source_id === row.external_source_id);
      if (idx >= 0) {
        db.events[idx] = { ...db.events[idx], ...row };
        updated++;
      } else {
        db.events.push({ ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() } as ClubEvent);
        inserted++;
      }
    }
    saveDemo(db);
    return { inserted, updated };
  }
  const existing = check(
    await sb().from('events').select('external_source_id').in('external_source_id', ids),
  ) as { external_source_id: string }[];
  const existingSet = new Set(existing.map((e) => e.external_source_id));
  // Zeilen nach Feldmenge gruppieren: PostgREST setzt fehlende Spalten einer Batch sonst auf NULL
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = Object.keys(row).sort().join(',');
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  for (const group of groups.values()) {
    check(await sb().from('events').upsert(group, { onConflict: 'external_source_id' }));
  }
  const updated = ids.filter((id) => existingSet.has(id)).length;
  return { inserted: ids.length - updated, updated };
}

// ---------------------------------------------------------------------------
// Rückmeldungen
// ---------------------------------------------------------------------------
export async function fetchAttendances(eventIds?: string[]): Promise<Attendance[]> {
  if (isDemoMode) {
    const all = loadDemo().attendances;
    return eventIds ? all.filter((a) => eventIds.includes(a.event_id)) : all;
  }
  if (eventIds && eventIds.length === 0) return [];
  // in Blöcken laden, damit die URL nicht zu lang wird
  if (eventIds) {
    const chunks: string[][] = [];
    for (let i = 0; i < eventIds.length; i += 100) chunks.push(eventIds.slice(i, i + 100));
    const results = await Promise.all(
      chunks.map(async (c) => check(await sb().from('attendances').select('*').in('event_id', c)) as Attendance[]),
    );
    return results.flat();
  }
  return check(await sb().from('attendances').select('*'));
}

export async function upsertAttendance(
  eventId: string,
  playerId: string,
  status: AttendanceStatus,
  reason: string | null,
  extra: Partial<Pick<Attendance, 'admin_override_from'>> = {},
): Promise<Attendance> {
  if (isDemoMode) {
    const db = loadDemo();
    const existing = db.attendances.find((a) => a.event_id === eventId && a.player_id === playerId);
    const att: Attendance = {
      id: existing?.id ?? crypto.randomUUID(),
      event_id: eventId,
      player_id: playerId,
      status,
      reason,
      updated_at: new Date().toISOString(),
      ...extra,
    };
    db.attendances = existing ? db.attendances.map((a) => (a.id === att.id ? att : a)) : [...db.attendances, att];
    saveDemo(db);
    return att;
  }
  return check(
    await sb()
      .from('attendances')
      .upsert(
        { event_id: eventId, player_id: playerId, status, reason, updated_at: new Date().toISOString(), ...extra },
        { onConflict: 'event_id,player_id' },
      )
      .select()
      .single(),
  );
}

export async function deleteAttendance(eventId: string, playerId: string): Promise<void> {
  if (isDemoMode) {
    const db = loadDemo();
    db.attendances = db.attendances.filter((a) => !(a.event_id === eventId && a.player_id === playerId));
    return saveDemo(db);
  }
  check(await sb().from('attendances').delete().eq('event_id', eventId).eq('player_id', playerId));
}

// ---------------------------------------------------------------------------
// Live-Updates
// ---------------------------------------------------------------------------
/** Ruft onChange auf, sobald sich Rückmeldungen oder Termine ändern. Gibt Unsubscribe zurück. */
let channelCounter = 0;
export function subscribeToChanges(onChange: () => void): () => void {
  if (isDemoMode) {
    const storageHandler = (e: StorageEvent) => e.key === DEMO_KEY && onChange();
    window.addEventListener('storage', storageHandler); // andere Tabs
    demoListeners.add(onChange);
    return () => {
      window.removeEventListener('storage', storageHandler);
      demoListeners.delete(onChange);
    };
  }
  const channel = sb()
    .channel(`live-changes-${++channelCounter}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'attendances' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'fines' }, onChange)
    .subscribe();
  return () => {
    void sb().removeChannel(channel);
  };
}

// ---------------------------------------------------------------------------
// Social Media
// ---------------------------------------------------------------------------
export async function uploadSocialImage(blob: Blob, path: string): Promise<string> {
  if (isDemoMode) {
    // Im Demo-Modus als Data-URL "speichern"
    return await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsDataURL(blob);
    });
  }
  check(await sb().storage.from(SOCIAL_BUCKET).upload(path, blob, { contentType: blob.type, upsert: true }));
  return sb().storage.from(SOCIAL_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function createSocialPost(post: Omit<SocialPost, 'id' | 'created_at'>): Promise<SocialPost> {
  if (isDemoMode) {
    const db = loadDemo();
    const saved: SocialPost = { ...post, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    db.socialPosts = [saved, ...(db.socialPosts ?? [])];
    saveDemo(db);
    return saved;
  }
  return check(await sb().from('social_posts').insert(post).select().single());
}

export async function fetchSocialPosts(): Promise<SocialPost[]> {
  if (isDemoMode) return loadDemo().socialPosts ?? [];
  return check(await sb().from('social_posts').select('*').order('created_at', { ascending: false }).limit(50));
}

// ---------------------------------------------------------------------------
// Strafen & Mannschaftskasse
// ---------------------------------------------------------------------------
const DEFAULT_CATALOG: [string, number][] = [
  ['Zeitung oder Fupa 11 (Kasten) (freiwillig)', 3000],
  ['Kleine Dummheit', 333],
  ['Große Dummheit', 889],
  ['Gelb wegen Meckern', 300],
  ['Zu spät zur Sitzung', 200],
  ['Elfer verschießen (Kasten) (freiwillig)', 3000],
  ['Gelb/Rote Karte', 500],
  ['Kein Präsentationsoutfit zum Spiel', 200],
  ['In der App falsch oder nicht abgestimmt', 200],
  ['Training gefehlt ohne abmelden', 300],
  ['Zu spät zum Spiel (ohne absagen)', 400],
  ['Rote Karte (Kasten Bier)', 3000],
  ['Zu spät zum Training (ohne absagen)', 200],
];

function demoKasse(db: DemoDb) {
  if (!db.fineCatalog) {
    db.fineCatalog = DEFAULT_CATALOG.map(([name, amount_cents], i) => ({
      id: crypto.randomUUID(), name, amount_cents, sort: i + 1, is_active: true, created_at: new Date().toISOString(),
    }));
  }
  db.fines ??= [];
  db.cashTx ??= [];
  db.settings ??= {};
  return db as Required<Pick<DemoDb, 'fineCatalog' | 'fines' | 'cashTx' | 'settings'>> & DemoDb;
}

export interface KasseData {
  catalog: FineCatalogItem[];
  fines: Fine[];
  transactions: CashTransaction[];
  settings: Record<string, string>;
}

export async function fetchKasse(): Promise<KasseData> {
  if (isDemoMode) {
    const db = demoKasse(loadDemo());
    return {
      catalog: [...db.fineCatalog].sort((a, b) => a.sort - b.sort),
      fines: [...db.fines].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      transactions: [...db.cashTx].sort((a, b) => b.tx_date.localeCompare(a.tx_date)),
      settings: { ...db.settings },
    };
  }
  const [catalog, fines, transactions, settings] = await Promise.all([
    sb().from('fine_catalog').select('*').order('sort').order('name'),
    sb().from('fines').select('*').order('created_at', { ascending: false }),
    sb().from('cash_transactions').select('*').order('tx_date', { ascending: false }),
    sb().from('app_settings').select('*'),
  ]);
  return {
    catalog: check(catalog),
    fines: check(fines),
    transactions: check(transactions),
    settings: Object.fromEntries((check(settings) as { key: string; value: string | null }[]).map((r) => [r.key, r.value ?? ''])),
  };
}

type Row = { id?: string } & Record<string, unknown>;

async function upsertRow<T extends { id: string }>(table: string, demoKey: 'fineCatalog' | 'fines' | 'cashTx', row: Row): Promise<T> {
  if (isDemoMode) {
    const db = demoKasse(loadDemo());
    const list = db[demoKey] as unknown as T[];
    const existing = row.id ? list.find((x) => x.id === row.id) : undefined;
    const saved = (existing
      ? { ...existing, ...row }
      : { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }) as unknown as T;
    (db[demoKey] as unknown as T[]) = existing ? list.map((x) => (x.id === saved.id ? saved : x)) : [...list, saved];
    saveDemo(db);
    return saved;
  }
  if (row.id) return check(await sb().from(table).update(row).eq('id', row.id).select().single());
  return check(await sb().from(table).insert(row).select().single());
}

async function deleteRow(table: string, demoKey: 'fineCatalog' | 'fines' | 'cashTx', id: string) {
  if (isDemoMode) {
    const db = demoKasse(loadDemo());
    (db[demoKey] as { id: string }[]) = (db[demoKey] as { id: string }[]).filter((x) => x.id !== id);
    return saveDemo(db);
  }
  check(await sb().from(table).delete().eq('id', id));
}

export const saveCatalogItem = (row: Partial<FineCatalogItem>) => upsertRow<FineCatalogItem>('fine_catalog', 'fineCatalog', row);
export const deleteCatalogItem = (id: string) => deleteRow('fine_catalog', 'fineCatalog', id);

export async function createFines(rows: Omit<Fine, 'id' | 'created_at' | 'reported_at' | 'paid_at' | 'paid_method' | 'status'>[]): Promise<void> {
  if (isDemoMode) {
    for (const r of rows) await upsertRow<Fine>('fines', 'fines', { ...r, status: 'OPEN', paid_method: null, reported_at: null, paid_at: null });
    return;
  }
  const saved = check(await sb().from('fines').insert(rows).select('id')) as { id: string }[];
  notifyFines(saved.map((f) => f.id));
}
export const updateFine = (row: Partial<Fine> & { id: string }) => upsertRow<Fine>('fines', 'fines', row);
export const deleteFine = (id: string) => deleteRow('fines', 'fines', id);

export const saveTransaction = (row: Partial<CashTransaction>) => upsertRow<CashTransaction>('cash_transactions', 'cashTx', row);
export const deleteTransaction = (id: string) => deleteRow('cash_transactions', 'cashTx', id);

export async function saveSetting(key: string, value: string): Promise<void> {
  if (isDemoMode) {
    const db = demoKasse(loadDemo());
    db.settings[key] = value;
    return saveDemo(db);
  }
  check(await sb().from('app_settings').upsert({ key, value }));
}

/** Alle Trainings ab einem Zeitpunkt inkl. Rückmeldungen (für die Statistik). */
export async function fetchStatsData(fromIso: string) {
  const events = (await fetchEvents(fromIso)).filter((e) => e.event_type === 'TRAINING');
  const attendances = await fetchAttendances(events.map((e) => e.id));
  return { events, attendances };
}

// ---------------------------------------------------------------------------
// Spielerprofile
// ---------------------------------------------------------------------------
const PHOTO_BUCKET = 'player-photos';

export async function updatePlayer(id: string, patch: Partial<Player>): Promise<Player> {
  if (isDemoMode) {
    const db = loadDemo();
    db.players = db.players.map((p) => (p.id === id ? { ...p, ...patch } : p));
    saveDemo(db);
    return db.players.find((p) => p.id === id)!;
  }
  return check(await sb().from('players').update(patch).eq('id', id).select().single());
}

/** Lädt ein (bereits verkleinertes) Profilfoto hoch und gibt die öffentliche URL zurück. */
export async function uploadPlayerPhoto(playerId: string, blob: Blob): Promise<string> {
  if (isDemoMode) {
    return await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsDataURL(blob);
    });
  }
  const path = `${playerId}.jpg`;
  check(await sb().storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true }));
  return `${sb().storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
}

export async function deletePlayerPhoto(playerId: string): Promise<void> {
  if (isDemoMode) return;
  check(await sb().storage.from(PHOTO_BUCKET).remove([`${playerId}.jpg`]));
}

// ---------------------------------------------------------------------------
// Einstellungen & Team-Code
// ---------------------------------------------------------------------------
export async function fetchSettings(): Promise<Record<string, string>> {
  if (isDemoMode) return { ...(demoKasse(loadDemo()).settings) };
  const rows = check(await sb().from('app_settings').select('*')) as { key: string; value: string | null }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.value ?? '']));
}

export async function hashTeamCode(code: string): Promise<string> {
  const data = new TextEncoder().encode(`sg2000:${code.trim().toLowerCase()}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// Strafen-Vorschläge
// ---------------------------------------------------------------------------
export async function fetchDismissals(): Promise<{ event_id: string; player_id: string }[]> {
  if (isDemoMode) return (loadDemo() as DemoDb & { dismissals?: { event_id: string; player_id: string }[] }).dismissals ?? [];
  return check(await sb().from('fine_dismissals').select('event_id,player_id'));
}

export async function dismissSuggestions(rows: { event_id: string; player_id: string }[]): Promise<void> {
  if (isDemoMode) {
    const db = loadDemo() as DemoDb & { dismissals?: { event_id: string; player_id: string }[] };
    db.dismissals = [...(db.dismissals ?? []), ...rows];
    return saveDemo(db);
  }
  check(await sb().from('fine_dismissals').upsert(rows, { onConflict: 'event_id,player_id' }));
}

/** Nach dem Eintragen von Strafen: Push an betroffene Spieler (still, Fehler egal) */
export function notifyFines(ids: string[]) {
  if (isDemoMode || !ids.length) return;
  void fetch('/api/notify-fines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Vorgemerkte Strafen (Übernahme aus der alten Kasse, Zuordnung bei Registrierung)
// ---------------------------------------------------------------------------
export interface PendingFine { id: string; name: string; title: string; amount_cents: number; fine_date: string }

export async function fetchPendingFines(): Promise<PendingFine[]> {
  if (isDemoMode) return [];
  const { data, error } = await sb().from('fine_imports').select('id,name,title,amount_cents,fine_date').is('fine_id', null).order('fine_date');
  if (error) return []; // Tabelle fehlt (Update 10 noch nicht ausgeführt)
  return data as PendingFine[];
}
