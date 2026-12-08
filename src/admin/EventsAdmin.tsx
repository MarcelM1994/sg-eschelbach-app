import { useMemo, useState } from 'react';
import { Copy, Pencil, Plus, Repeat, Trash2, Trophy } from 'lucide-react';
import { useToast } from '../components/Toast';
import type { ClubData } from '../hooks/useClubData';
import * as api from '../lib/api';
import { buildRoster, eventHeadline, squadLabel } from '../lib/eventUtils';
import { formatDate, formatTime, formatWeekday, isPast } from '../lib/time';
import { buildWhatsAppText, copyToClipboard } from '../lib/whatsapp';
import type { ClubEvent, EventType } from '../lib/types';
import { STATUS_LABELS } from '../lib/types';
import { EventForm } from './EventForm';
import { ResultDialog } from './ResultDialog';

export function EventsAdmin({ data }: { data: ClubData }) {
  const toast = useToast();
  const [editing, setEditing] = useState<ClubEvent | null>(null);
  const [creating, setCreating] = useState<EventType | null>(null);
  const [resultFor, setResultFor] = useState<ClubEvent | null>(null);
  const [showPast, setShowPast] = useState(false);

  const list = useMemo(() => {
    const l = data.events.filter((e) => (showPast ? isPast(e.starts_at) : !isPast(e.starts_at)));
    return showPast ? [...l].reverse() : l;
  }, [data.events, showPast]);

  async function save(inputs: Parameters<typeof api.saveEvents>[0]) {
    await api.saveEvents(inputs);
    await data.reload();
    toast(inputs.length > 1 ? `${inputs.length} Termine gespeichert` : 'Termin gespeichert');
  }

  async function remove(e: ClubEvent) {
    if (!confirm(`„${eventHeadline(e)}“ am ${formatDate(e.starts_at)} wirklich löschen? Alle Rückmeldungen gehen verloren.`)) return;
    try {
      await api.deleteEvent(e.id);
      await data.reload();
      toast('Termin gelöscht');
    } catch (err) {
      toast(String(err), 'error');
    }
  }

  async function copy(e: ClubEvent) {
    await copyToClipboard(buildWhatsAppText(e, data.players, data.attendances));
    toast('WhatsApp-Info kopiert');
  }

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button onClick={() => setCreating('MATCH')} className="btn-primary"><Plus size={16} /> Spiel</button>
        <button onClick={() => setCreating('TRAINING')} className="btn-secondary"><Repeat size={16} /> Training / Serie</button>
      </div>
      <label className="mb-3 flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} className="h-4 w-4 accent-club-600" />
        Vergangene Termine anzeigen (z. B. für Ergebnisse)
      </label>

      <ul className="space-y-2">
        {list.map((e) => {
          const r = buildRoster(e, data.players, data.attendances);
          return (
            <li key={e.id} className="card !p-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-500">
                    {formatWeekday(e.starts_at)}, {formatDate(e.starts_at)} · {formatTime(e.starts_at)} · {squadLabel(e.squad)}
                    {e.external_source_id && !e.external_source_id.startsWith('seed') && <span className="ml-1 rounded bg-slate-100 px-1">fussball.de</span>}
                  </div>
                  <div className="truncate font-semibold">{eventHeadline(e)}</div>
                  <div className="text-xs text-slate-500">
                    ✅ {r.yesPlayers} ({r.yesGK} TW) · ❓ {r.maybe.length} · ❌ {r.no.length} · ⏳ {r.open.length}
                    {e.event_type === 'MATCH' && e.match_status !== 'SCHEDULED' && (
                      <> · {STATUS_LABELS[e.match_status]}{e.home_score != null ? ` ${e.home_score}:${e.away_score}` : ''}</>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  {e.event_type === 'MATCH' && (
                    <IconBtn label="Ergebnis eintragen" onClick={() => setResultFor(e)}><Trophy size={18} /></IconBtn>
                  )}
                  <IconBtn label="WhatsApp-Info kopieren" onClick={() => copy(e)}><Copy size={18} /></IconBtn>
                  <IconBtn label="Bearbeiten" onClick={() => setEditing(e)}><Pencil size={18} /></IconBtn>
                  <IconBtn label="Löschen" onClick={() => remove(e)} danger><Trash2 size={18} /></IconBtn>
                </div>
              </div>
            </li>
          );
        })}
        {list.length === 0 && <li className="py-10 text-center text-sm text-slate-500">Keine Termine.</li>}
      </ul>

      {(creating || editing) && (
        <EventForm
          initial={editing ?? undefined}
          defaultType={creating ?? undefined}
          onSave={save}
          onClose={() => { setCreating(null); setEditing(null); }}
        />
      )}
      {resultFor && (
        <ResultDialog
          event={resultFor}
          onClose={() => setResultFor(null)}
          onSave={async (patch) => {
            const { id: _id, created_at: _c, ...rest } = resultFor;
            await save([{ ...rest, ...patch, id: resultFor.id }]);
          }}
        />
      )}
    </div>
  );
}

function IconBtn({ children, label, onClick, danger }: { children: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`rounded-lg p-2 ${danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-600 hover:bg-slate-100'}`}
    >
      {children}
    </button>
  );
}
