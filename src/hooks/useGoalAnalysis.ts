import { useEffect, useState } from 'react';
import { isDemoMode } from '../config';
import type { GoalAnalysis } from '../lib/goals';
import demo from '../data/goalAnalysisDemo.json';

const KEY = (squad: string) => `sge-goals-cache-${squad}`;

/**
 * Toranalyse einer Mannschaft über /api/goal-analysis.
 * Letzter Stand bleibt offline verfügbar; im Demo-Modus (ohne Server) wird ein Beispielstand gezeigt.
 */
export function useGoalAnalysis(squad: string) {
  const fallback = () => (demo as GoalAnalysis[]).find((d) => d.squad === squad) ?? null;
  const read = (): GoalAnalysis | null => {
    try {
      return JSON.parse(localStorage.getItem(KEY(squad)) ?? 'null');
    } catch {
      return null;
    }
  };
  const [data, setData] = useState<GoalAnalysis | null>(read);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    let retried = false;
    setData(read());
    setError(null);
    setLoading(true);

    const load = () =>
      fetch(`/api/goal-analysis?squad=${squad === '2. Mannschaft' ? 2 : 1}`)
        .then(async (r) => {
          const j = await r.json().catch(() => ({}));
          if (!r.ok || !j.teams) throw new Error(j.error || `HTTP ${r.status}`);
          return j as GoalAnalysis;
        })
        .then((a) => {
          if (!alive) return;
          setData(a);
          localStorage.setItem(KEY(squad), JSON.stringify(a));
          // Beim ersten Abruf einer Saison kann das Zeitlimit greifen → einmal nachladen
          if (!a.complete && !retried) { retried = true; setTimeout(load, 1500); } else setLoading(false);
        })
        .catch((e) => {
          if (!alive) return;
          setLoading(false);
          if (isDemoMode || import.meta.env.DEV) setData((d) => d ?? fallback());
          setError(e instanceof Error ? e.message : String(e));
        });
    load();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [squad]);

  return { data, error, loading };
}
