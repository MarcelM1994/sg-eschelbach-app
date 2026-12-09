import { useCallback, useEffect, useState } from 'react';
import * as api from '../lib/api';
import type { KasseData } from '../lib/api';

const EMPTY: KasseData = { catalog: [], fines: [], transactions: [], settings: {} };

export function useKasse() {
  const [data, setData] = useState<KasseData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await api.fetchKasse());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = api.subscribeToChanges(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 400);
    });
    const onFocus = () => void reload();
    window.addEventListener('focus', onFocus);
    return () => {
      unsubscribe();
      clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [reload]);

  return { ...data, loading, error, reload };
}

export type KasseState = ReturnType<typeof useKasse>;

/** Kassenstand: bezahlte Strafen + Einnahmen − Ausgaben */
export function kasseTotals(k: Pick<KasseData, 'fines' | 'transactions'>) {
  const paid = k.fines.filter((f) => f.status === 'PAID').reduce((s, f) => s + f.amount_cents, 0);
  const open = k.fines.filter((f) => f.status === 'OPEN' || f.status === 'REPORTED').reduce((s, f) => s + f.amount_cents, 0);
  const inc = k.transactions.filter((t) => t.kind === 'IN').reduce((s, t) => s + t.amount_cents, 0);
  const out = k.transactions.filter((t) => t.kind === 'OUT').reduce((s, t) => s + t.amount_cents, 0);
  return { balance: paid + inc - out, open, paidFines: paid, income: inc, expenses: out };
}
