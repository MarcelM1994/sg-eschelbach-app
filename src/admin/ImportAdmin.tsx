import { useMemo, useState } from 'react';
import { AlertTriangle, FileJson, Loader2, RefreshCw, Upload } from 'lucide-react';
import { effectiveAdminPin } from '../config';
import { useToast } from '../components/Toast';
import type { ClubData } from '../hooks/useClubData';
import { importMatches, previewMatchImport, SAMPLE_IMPORT } from '../lib/matchSync';
import { formatDate, formatTime } from '../lib/time';
import type { Squad } from '../lib/types';
import { SQUADS, STATUS_LABELS } from '../lib/types';

export function ImportAdmin({ data }: { data: ClubData }) {
  const toast = useToast();
  const [json, setJson] = useState('');
  const [forceSquad, setForceSquad] = useState<Squad | ''>('');
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncLog, setSyncLog] = useState<string[] | null>(null);

  async function syncNow() {
    setSyncing(true);
    setSyncLog(null);
    try {
      const res = await fetch('/api/sync-fussballde', { method: 'POST', headers: { 'x-admin-pin': effectiveAdminPin } });
      const json = (await res.json().catch(() => null)) as
        | { inserted: number; updated: number; unchanged: number; changes: string[]; errors: string[]; error?: string }
        | null;
      if (!res.ok || !json || json.error) throw new Error(json?.error ?? `HTTP ${res.status} – läuft die App auf Vercel?`);
      await data.reload();
      setSyncLog([...json.changes, ...json.errors.map((e) => `⚠️ ${e}`)]);
      toast(`fussball.de: ${json.inserted} neu, ${json.updated} geändert, ${json.unchanged} unverändert`);
    } catch (err) {
      toast(`Aktualisierung fehlgeschlagen: ${err instanceof Error ? err.message : err}`, 'error');
    } finally {
      setSyncing(false);
    }
  }

  const opts = useMemo(() => ({ forceSquad: forceSquad || undefined }), [forceSquad]);
  const preview = useMemo(() => (json.trim() ? previewMatchImport(json, opts) : null), [json, opts]);
  const existingIds = useMemo(() => new Set(data.events.map((e) => e.external_source_id).filter(Boolean)), [data.events]);

  async function onFile(file: File) {
    setJson(await file.text());
  }

  async function runImport() {
    setBusy(true);
    try {
      const res = await importMatches(json, opts);
      await data.reload();
      toast(`Import: ${res.inserted} neu, ${res.updated} aktualisiert${res.skipped ? `, ${res.skipped} übersprungen` : ''}`);
    } catch (err) {
      toast(`Import fehlgeschlagen: ${err instanceof Error ? err.message : err}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card text-sm text-slate-600">
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-900"><RefreshCw size={18} /> Automatischer Abgleich</h2>
        <p>
          Spielplan und Ergebnisse der 1. und 2. Mannschaft werden jede Nacht automatisch von fussball.de geholt.
          Neue Spiele, verlegte Termine und Ergebnisse landen so ohne Zutun in der App.
        </p>
        <button onClick={syncNow} disabled={syncing} className="btn-primary mt-3 w-full">
          {syncing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Jetzt von fussball.de aktualisieren
        </button>
        {syncLog && (
          <ul className="mt-2 max-h-40 overflow-y-auto text-xs">
            {syncLog.length ? syncLog.map((l, i) => <li key={i}>{l}</li>) : <li>Alles aktuell – keine Änderungen.</li>}
          </ul>
        )}
      </div>

      <div className="card text-sm text-slate-600">
        <h2 className="mb-1 flex items-center gap-2 text-base font-semibold text-slate-900"><FileJson size={18} /> Manueller JSON-Import</h2>
        <p>
          JSON-Array aus dem Scraper einfügen oder als Datei hochladen. Spiele werden über ihre fussball.de-ID
          duplikatfrei angelegt bzw. aktualisiert (Anstoß, Ergebnis, Status). Treffpunkt und manuell gepflegte Daten bleiben erhalten.
        </p>
        <button onClick={() => setJson(JSON.stringify(SAMPLE_IMPORT, null, 2))} className="mt-2 text-club-600 underline">
          Beispiel-JSON einfügen
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="btn-secondary cursor-pointer">
          <Upload size={16} /> JSON-Datei
          <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        <select className="input !w-auto" value={forceSquad} onChange={(e) => setForceSquad(e.target.value as Squad | '')}>
          <option value="">Mannschaft automatisch erkennen</option>
          {SQUADS.map((s) => <option key={s} value={s}>Alle als {s}</option>)}
        </select>
      </div>

      <textarea
        value={json}
        onChange={(e) => setJson(e.target.value)}
        rows={10}
        spellCheck={false}
        placeholder='[{ "id": "…", "kickoff": "…", "homeTeam": "…", "awayTeam": "…" }]'
        className="input font-mono text-xs"
      />

      {preview && (
        <div className="space-y-3">
          {preview.errors.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle size={16} /> {preview.errors.length} Einträge werden übersprungen</div>
              <ul className="list-inside list-disc text-xs">
                {preview.errors.slice(0, 10).map((e, i) => (
                  <li key={i}>{e.index >= 0 ? `#${e.index + 1}${e.id ? ` (${e.id})` : ''}: ` : ''}{e.message}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.valid.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr><th className="p-2">Datum</th><th className="p-2">Spiel</th><th className="p-2">Team</th><th className="p-2">Status</th><th className="p-2" /></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.valid.map(({ row }) => (
                    <tr key={row.external_source_id}>
                      <td className="whitespace-nowrap p-2">{formatDate(row.starts_at)} {formatTime(row.starts_at)}</td>
                      <td className="p-2">{row.title}{row.home_score != null && <b> {row.home_score}:{row.away_score}</b>}</td>
                      <td className="whitespace-nowrap p-2">{row.squad.replace(' Mannschaft', '')}</td>
                      <td className="p-2">{STATUS_LABELS[row.match_status]}</td>
                      <td className="p-2">
                        <span className={`badge ${existingIds.has(row.external_source_id) ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800'}`}>
                          {existingIds.has(row.external_source_id) ? 'Update' : 'Neu'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <button disabled={busy || !preview.valid.length} onClick={runImport} className="btn-primary w-full">
            {busy ? 'Importiere …' : `${preview.valid.length} Spiele importieren`}
          </button>
        </div>
      )}
    </div>
  );
}
