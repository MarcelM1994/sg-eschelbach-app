import { useEffect, useState } from 'react';

export interface TableRow {
  rank: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals: string;
  diff: number;
  points: number;
  own: boolean;
  trend: 'up' | 'down' | 'same' | null;
  logoId?: string | null;
}
export interface LeagueTable {
  squad: string;
  league: string;
  rows: TableRow[];
  fetchedAt: string;
}

const KEY = 'sge-tables-cache';

/** Ligatabellen über /api/tables (fussball.de, serverseitig 1 h gecacht). Letzter Stand bleibt offline verfügbar. */
export function useTables() {
  const [tables, setTables] = useState<LeagueTable[] | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/tables')
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.tables) throw new Error(j.error || `HTTP ${r.status}`);
        return j.tables as LeagueTable[];
      })
      .then((t) => {
        if (!alive) return;
        setTables(t);
        setError(null);
        localStorage.setItem(KEY, JSON.stringify(t));
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => { alive = false; };
  }, []);

  return { tables, error };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');

/** Tabellenplatz eines Teams (Gegner) in der Tabelle einer Mannschaft */
export function findRow(table: LeagueTable | undefined, team: string | null | undefined): TableRow | undefined {
  if (!table || !team) return undefined;
  const n = norm(team);
  return table.rows.find((r) => norm(r.team) === n) ?? table.rows.find((r) => norm(r.team).includes(n) || n.includes(norm(r.team)));
}
