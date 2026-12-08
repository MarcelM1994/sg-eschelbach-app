import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Modal } from '../components/Modal';
import { config } from '../config';
import type { ClubEvent, MatchStatus } from '../lib/types';
import { STATUS_LABELS } from '../lib/types';

interface Props {
  event: ClubEvent;
  onSave: (patch: Pick<ClubEvent, 'home_score' | 'away_score' | 'match_status'>) => Promise<void>;
  onClose: () => void;
}

/** Schnelleingabe für Ergebnisse (auch während des Spiels als LIVE-Stand). */
export function ResultDialog({ event, onSave, onClose }: Props) {
  const [home, setHome] = useState(event.home_score ?? 0);
  const [away, setAway] = useState(event.away_score ?? 0);
  const [status, setStatus] = useState<MatchStatus>(event.match_status === 'SCHEDULED' ? 'FINISHED' : event.match_status);
  const [saving, setSaving] = useState(false);

  const homeName = event.is_home === false ? event.opponent ?? 'Heim' : config.clubShortName;
  const awayName = event.is_home === false ? config.clubShortName : event.opponent ?? 'Gast';

  return (
    <Modal
      title="Ergebnis eintragen"
      onClose={onClose}
      footer={
        <button
          disabled={saving}
          className="btn-primary w-full"
          onClick={async () => {
            setSaving(true);
            try {
              const clear = status === 'SCHEDULED' || status === 'CANCELED';
              await onSave({ home_score: clear ? null : home, away_score: clear ? null : away, match_status: status });
              onClose();
            } finally {
              setSaving(false);
            }
          }}
        >
          Speichern
        </button>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <ScoreStepper label={homeName} value={home} onChange={setHome} />
        <ScoreStepper label={awayName} value={away} onChange={setAway} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        {(Object.keys(STATUS_LABELS) as MatchStatus[]).map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`rounded-xl border-2 py-2 text-sm font-semibold ${status === s ? 'border-club-600 bg-club-50 text-club-700' : 'border-slate-200 text-slate-600'}`}
          >
            {STATUS_LABELS[s]}
          </button>
        ))}
      </div>
    </Modal>
  );
}

function ScoreStepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col items-center">
      <span className="mb-2 h-10 text-center text-sm font-medium leading-tight text-slate-700">{label}</span>
      <div className="flex items-center gap-2">
        <button onClick={() => onChange(Math.max(0, value - 1))} className="rounded-full bg-slate-100 p-2 hover:bg-slate-200" aria-label="weniger"><Minus size={18} /></button>
        <span className="w-12 text-center text-4xl font-extrabold tabular-nums">{value}</span>
        <button onClick={() => onChange(value + 1)} className="rounded-full bg-slate-100 p-2 hover:bg-slate-200" aria-label="mehr"><Plus size={18} /></button>
      </div>
    </div>
  );
}
