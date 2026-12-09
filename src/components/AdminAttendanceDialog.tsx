import { useState } from 'react';
import { Check, HelpCircle, RotateCcw, X } from 'lucide-react';
import type { Attendance, AttendanceStatus, Player } from '../lib/types';
import { Modal } from './Modal';

interface Props {
  player: Player;
  current?: Attendance;
  title: string;
  onSave: (status: AttendanceStatus | null, reason: string | null) => void;
  onClose: () => void;
}

/** Trainer trägt die Rückmeldung eines Spielers um (auch nach Abstimmungsschluss). */
export function AdminAttendanceDialog({ player, current, title, onSave, onClose }: Props) {
  const [reason, setReason] = useState(current?.reason ?? '');
  const r = reason.trim() || null;
  const opt = (status: AttendanceStatus | null, label: string, icon: React.ReactNode, cls: string) => (
    <button
      onClick={() => onSave(status, status === 'YES' || status === null ? null : r)}
      className={`flex items-center justify-center gap-1.5 rounded-xl border-2 py-2.5 text-sm font-semibold ${
        (current?.status ?? null) === status ? `${cls} text-white` : 'border-slate-200 text-slate-700 hover:bg-slate-50'
      }`}
    >
      {icon} {label}
    </button>
  );
  return (
    <Modal title={player.name} onClose={onClose}>
      <p className="mb-3 text-sm text-slate-600">{title}</p>
      <div className="grid grid-cols-2 gap-2">
        {opt('YES', 'Dabei', <Check size={16} />, 'border-emerald-600 bg-emerald-600')}
        {opt('MAYBE', 'Unsicher', <HelpCircle size={16} />, 'border-amber-500 bg-amber-500')}
        {opt('NO', 'Nicht dabei', <X size={16} />, 'border-red-600 bg-red-600')}
        {opt(null, 'Keine Rückmeldung', <RotateCcw size={16} />, 'border-slate-500 bg-slate-500')}
      </div>
      <label className="label mt-4">Grund / Notiz (optional, bei Absage/Unsicher)</label>
      <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="z. B. kurzfristig krank" />
      <p className="mt-2 text-xs text-slate-500">Änderungen fließen auch in die Trainingsstatistik ein.</p>
    </Modal>
  );
}
