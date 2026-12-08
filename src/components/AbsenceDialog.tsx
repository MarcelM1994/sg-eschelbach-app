import { useState } from 'react';
import { Modal } from './Modal';

const QUICK_REASONS = ['Arbeit', 'Krank', 'Verletzt', 'Urlaub', 'Familie', 'Studium/Schule'];

interface Props {
  title: string;
  required: boolean;
  initialReason?: string | null;
  mode: 'NO' | 'MAYBE';
  onSubmit: (reason: string | null) => void;
  onClose: () => void;
}

export function AbsenceDialog({ title, required, initialReason, mode, onSubmit, onClose }: Props) {
  const [reason, setReason] = useState(initialReason ?? '');
  const trimmed = reason.trim();
  const invalid = required && !trimmed;

  return (
    <Modal
      title={mode === 'NO' ? 'Absage' : 'Unsicher'}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button onClick={onClose} className="btn-secondary flex-1">Abbrechen</button>
          <button
            disabled={invalid}
            onClick={() => onSubmit(trimmed || null)}
            className={`flex-1 ${mode === 'NO' ? 'btn-danger' : 'btn-warning'}`}
          >
            {mode === 'NO' ? 'Absagen' : 'Speichern'}
          </button>
        </div>
      }
    >
      <p className="mb-3 text-sm text-slate-600">{title}</p>
      <label className="mb-1 block text-sm font-medium text-slate-700">
        Grund {required ? <span className="text-red-600">*</span> : <span className="text-slate-400">(optional)</span>}
      </label>
      <textarea
        autoFocus
        rows={2}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={200}
        placeholder={mode === 'NO' ? 'z. B. Arbeit, verletzt …' : 'z. B. entscheidet sich Freitag'}
        className="input resize-none"
      />
      {mode === 'NO' && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {QUICK_REASONS.map((r) => (
            <button
              key={r}
              onClick={() => setReason(r)}
              className={`rounded-full border px-3 py-1 text-sm ${
                trimmed === r ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      )}
      {required && <p className="mt-3 text-xs text-slate-500">Bei Spielen ist ein Absagegrund Pflicht.</p>}
    </Modal>
  );
}
