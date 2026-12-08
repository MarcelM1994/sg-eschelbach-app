import { useState } from 'react';
import { Modal } from '../components/Modal';
import { config } from '../config';
import { addDays, berlinToIso, isoToLocalInput, localInputToIso, todayBerlin, weekdayOf } from '../lib/time';
import type { ClubEvent, EventInput, EventSquad, EventType, MatchStatus } from '../lib/types';
import { STATUS_LABELS } from '../lib/types';

interface Props {
  initial?: ClubEvent;
  defaultType?: EventType;
  onSave: (events: EventInput[]) => Promise<void>;
  onClose: () => void;
}

const WEEKDAYS = [
  { d: 1, l: 'Mo' }, { d: 2, l: 'Di' }, { d: 3, l: 'Mi' }, { d: 4, l: 'Do' },
  { d: 5, l: 'Fr' }, { d: 6, l: 'Sa' }, { d: 0, l: 'So' },
];

export function EventForm({ initial, defaultType = 'MATCH', onSave, onClose }: Props) {
  const isEdit = !!initial;
  const [type, setType] = useState<EventType>(initial?.event_type ?? defaultType);
  const [title, setTitle] = useState(initial?.title ?? (defaultType === 'TRAINING' ? 'Training' : ''));
  const [squad, setSquad] = useState<EventSquad>(initial?.squad ?? (defaultType === 'TRAINING' ? 'BOTH' : '1. Mannschaft'));
  const [competition, setCompetition] = useState(initial?.competition ?? '');
  const [startsAt, setStartsAt] = useState(isoToLocalInput(initial?.starts_at));
  const [meetAt, setMeetAt] = useState(isoToLocalInput(initial?.meet_at));
  const [location, setLocation] = useState(initial?.location ?? config.homeGround);
  const [opponent, setOpponent] = useState(initial?.opponent ?? '');
  const [isHome, setIsHome] = useState<boolean>(initial?.is_home ?? true);
  const [status, setStatus] = useState<MatchStatus>(initial?.match_status ?? 'SCHEDULED');
  const [homeScore, setHomeScore] = useState(initial?.home_score?.toString() ?? '');
  const [awayScore, setAwayScore] = useState(initial?.away_score?.toString() ?? '');

  // Serientermine
  const [series, setSeries] = useState(!isEdit && defaultType === 'TRAINING');
  const [seriesStart, setSeriesStart] = useState(todayBerlin());
  const [seriesWeeks, setSeriesWeeks] = useState(8);
  const [seriesDays, setSeriesDays] = useState<number[]>([2, 4]);
  const [seriesTime, setSeriesTime] = useState('19:00');
  const [seriesMeetBefore, setSeriesMeetBefore] = useState(config.meetMinutesBeforeTraining);

  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const isMatch = type === 'MATCH';
  const seriesDates = series ? computeSeriesDates(seriesStart, seriesWeeks, seriesDays) : [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const base = {
      title: isMatch
        ? (title.trim() || (isHome ? `${config.clubShortName} – ${opponent.trim()}` : `${opponent.trim()} – ${config.clubShortName}`))
        : title.trim() || (type === 'TRAINING' ? 'Training' : 'Termin'),
      event_type: type,
      squad,
      competition: competition.trim() || null,
      location: location.trim() || null,
      opponent: isMatch ? opponent.trim() || null : null,
      is_home: isMatch ? isHome : null,
      match_status: isMatch ? status : 'SCHEDULED' as MatchStatus,
      home_score: isMatch && homeScore !== '' ? Number(homeScore) : null,
      away_score: isMatch && awayScore !== '' ? Number(awayScore) : null,
      external_source_id: initial?.external_source_id ?? null,
    };
    if (isMatch && !opponent.trim()) return setErr('Bitte Gegner angeben.');

    let inputs: EventInput[];
    if (series && !isEdit) {
      if (!seriesDates.length) return setErr('Keine Termine in der Serie – Wochentage wählen.');
      const [hh, mm] = seriesTime.split(':').map(Number);
      inputs = seriesDates.map((d) => {
        const [y, m, day] = d.split('-').map(Number);
        const starts = berlinToIso(y, m, day, hh, mm);
        return {
          ...base,
          starts_at: starts,
          meet_at: seriesMeetBefore > 0 ? new Date(new Date(starts).getTime() - seriesMeetBefore * 60000).toISOString() : null,
        };
      });
    } else {
      const starts = localInputToIso(startsAt);
      if (!starts) return setErr('Bitte Datum und Uhrzeit angeben.');
      inputs = [{ ...base, id: initial?.id, starts_at: starts, meet_at: meetAt ? localInputToIso(meetAt) : null }];
    }

    setSaving(true);
    try {
      await onSave(inputs);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={isEdit ? 'Termin bearbeiten' : 'Neuer Termin'}
      onClose={onClose}
      wide
      footer={
        <div className="flex items-center gap-2">
          {err && <p className="mr-auto text-sm text-red-600">{err}</p>}
          <button type="button" onClick={onClose} className="btn-secondary ml-auto">Abbrechen</button>
          <button form="event-form" disabled={saving} className="btn-primary">
            {saving ? 'Speichern …' : series && !isEdit ? `${seriesDates.length} Termine anlegen` : 'Speichern'}
          </button>
        </div>
      }
    >
      <form id="event-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <span className="label">Art</span>
          <div className="grid grid-cols-3 gap-2">
            {(['MATCH', 'TRAINING', 'OTHER'] as EventType[]).map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => {
                  setType(t);
                  if (t !== 'TRAINING') setSeries(false);
                  if (t === 'TRAINING' && !title) setTitle('Training');
                }}
                className={`rounded-xl border-2 py-2 text-sm font-semibold ${type === t ? 'border-club-600 bg-club-50 text-club-700' : 'border-slate-200 text-slate-600'}`}
              >
                {t === 'MATCH' ? 'Spiel' : t === 'TRAINING' ? 'Training' : 'Sonstiges'}
              </button>
            ))}
          </div>
        </div>

        <label>
          <span className="label">Mannschaft</span>
          <select className="input" value={squad} onChange={(e) => setSquad(e.target.value as EventSquad)}>
            <option value="1. Mannschaft">1. Mannschaft</option>
            <option value="2. Mannschaft">2. Mannschaft</option>
            <option value="BOTH">Beide Mannschaften</option>
          </select>
        </label>

        {isMatch ? (
          <label>
            <span className="label">Wettbewerb</span>
            <input className="input" list="competitions" value={competition} onChange={(e) => setCompetition(e.target.value)} placeholder="Kreisliga, Pokal …" />
            <datalist id="competitions">
              <option value="Kreisliga" /><option value="Kreisklasse A" /><option value="Kreisklasse B" />
              <option value="Kreispokal" /><option value="Freundschaftsspiel" /><option value="Hallenturnier" />
            </datalist>
          </label>
        ) : (
          <label>
            <span className="label">Titel</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Training" />
          </label>
        )}

        {isMatch && (
          <>
            <label>
              <span className="label">Gegner *</span>
              <input className="input" value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder="z. B. FC Musterbach" />
            </label>
            <div>
              <span className="label">Spielort</span>
              <div className="grid grid-cols-2 gap-2">
                {[true, false].map((h) => (
                  <button
                    type="button"
                    key={String(h)}
                    onClick={() => { setIsHome(h); if (h) setLocation(config.homeGround); else if (location === config.homeGround) setLocation(''); }}
                    className={`rounded-xl border-2 py-2 text-sm font-semibold ${isHome === h ? 'border-club-600 bg-club-50 text-club-700' : 'border-slate-200 text-slate-600'}`}
                  >
                    {h ? 'Heim' : 'Auswärts'}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {type === 'TRAINING' && !isEdit && (
          <label className="flex items-center gap-2 sm:col-span-2">
            <input type="checkbox" checked={series} onChange={(e) => setSeries(e.target.checked)} className="h-4 w-4 accent-club-600" />
            <span className="text-sm font-medium">Serientermin (wöchentlich wiederholen)</span>
          </label>
        )}

        {series && !isEdit ? (
          <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:col-span-2 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className="label">Wochentage</span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map(({ d, l }) => (
                  <button
                    type="button"
                    key={d}
                    onClick={() => setSeriesDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))}
                    className={`h-10 w-10 rounded-full border-2 text-sm font-semibold ${seriesDays.includes(d) ? 'border-club-600 bg-club-600 text-white' : 'border-slate-300 bg-white text-slate-600'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <label>
              <span className="label">Ab Datum</span>
              <input type="date" className="input" value={seriesStart} onChange={(e) => setSeriesStart(e.target.value)} />
            </label>
            <label>
              <span className="label">Anzahl Wochen</span>
              <input type="number" min={1} max={52} className="input" value={seriesWeeks} onChange={(e) => setSeriesWeeks(Math.max(1, Math.min(52, Number(e.target.value) || 1)))} />
            </label>
            <label>
              <span className="label">Uhrzeit</span>
              <input type="time" className="input" value={seriesTime} onChange={(e) => setSeriesTime(e.target.value)} />
            </label>
            <label>
              <span className="label">Treffpunkt (Min. vorher)</span>
              <input type="number" min={0} max={180} step={5} className="input" value={seriesMeetBefore} onChange={(e) => setSeriesMeetBefore(Number(e.target.value) || 0)} />
            </label>
            <p className="text-xs text-slate-500 sm:col-span-2">
              {seriesDates.length} Termine: {seriesDates.slice(0, 4).map((d) => d.split('-').reverse().join('.')).join(', ')}
              {seriesDates.length > 4 ? ' …' : ''}
            </p>
          </div>
        ) : (
          <>
            <label>
              <span className="label">{isMatch ? 'Anstoß *' : 'Beginn *'}</span>
              <input
                type="datetime-local"
                className="input"
                value={startsAt}
                onChange={(e) => {
                  const prevStart = startsAt;
                  setStartsAt(e.target.value);
                  // Treffpunkt automatisch vorschlagen
                  if (!meetAt || meetAt === suggestMeet(prevStart, isMatch)) setMeetAt(suggestMeet(e.target.value, isMatch));
                }}
              />
            </label>
            <label>
              <span className="label">Treffpunkt</span>
              <input type="datetime-local" className="input" value={meetAt} onChange={(e) => setMeetAt(e.target.value)} />
            </label>
          </>
        )}

        <label className="sm:col-span-2">
          <span className="label">Ort / Adresse</span>
          <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Sportplatz, Straße, PLZ Ort" />
        </label>

        {isMatch && isEdit && (
          <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:col-span-2 sm:grid-cols-3">
            <label>
              <span className="label">Status</span>
              <select className="input" value={status} onChange={(e) => setStatus(e.target.value as MatchStatus)}>
                {(Object.keys(STATUS_LABELS) as MatchStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </label>
            <label>
              <span className="label">Tore Heim</span>
              <input type="number" min={0} inputMode="numeric" className="input" value={homeScore} onChange={(e) => setHomeScore(e.target.value)} />
            </label>
            <label>
              <span className="label">Tore Gast</span>
              <input type="number" min={0} inputMode="numeric" className="input" value={awayScore} onChange={(e) => setAwayScore(e.target.value)} />
            </label>
          </div>
        )}
      </form>
    </Modal>
  );
}

function suggestMeet(localValue: string, isMatch: boolean): string {
  const iso = localInputToIso(localValue);
  if (!iso) return '';
  return isoToLocalInput(new Date(new Date(iso).getTime() - (isMatch ? config.meetMinutesBeforeMatch : config.meetMinutesBeforeTraining) * 60000).toISOString());
}

function computeSeriesDates(start: string, weeks: number, days: number[]): string[] {
  if (!start || !days.length) return [];
  const out: string[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    if (days.includes(weekdayOf(d))) out.push(d);
  }
  return out;
}
