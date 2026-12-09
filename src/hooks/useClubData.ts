import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../lib/api';
import type { Attendance, AttendanceStatus, ClubEvent, Player } from '../lib/types';

const HISTORY_DAYS = 120;

export function useClubData() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pendingWrites = useRef(0);
  const attRef = useRef<Attendance[]>([]);
  attRef.current = attendances;

  const reload = useCallback(async () => {
    try {
      const from = new Date(Date.now() - HISTORY_DAYS * 86400000).toISOString();
      const [p, e] = await Promise.all([api.fetchPlayers(), api.fetchEvents(from)]);
      const a = await api.fetchAttendances(e.map((x) => x.id));
      setPlayers(p);
      setEvents(e);
      // laufende optimistische Schreibvorgänge nicht überschreiben
      if (pendingWrites.current === 0) setAttendances(a);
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
      timer = setTimeout(() => void reload(), 250); // entprellen
    });
    const onFocus = () => void reload();
    window.addEventListener('focus', onFocus);
    return () => {
      unsubscribe();
      clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [reload]);

  /** Optimistisches Speichern einer Rückmeldung. Wirft bei Fehler (UI wird zurückgesetzt). */
  const setAttendance = useCallback(
    async (eventId: string, playerId: string, status: AttendanceStatus | null, reason: string | null = null, byAdmin = false) => {
      let previous: Attendance | undefined = attRef.current.find((a) => a.event_id === eventId && a.player_id === playerId);
      // Trainer-Korrektur merken (für Strafen-Vorschläge): ursprünglicher Status des Spielers
      const extra: Partial<Pick<Attendance, 'admin_override_from'>> = {};
      if (byAdmin) {
        const original = previous?.admin_override_from ?? previous?.status ?? 'NONE';
        extra.admin_override_from = original === status ? null : original;
      } else if (previous?.admin_override_from) {
        extra.admin_override_from = null;
      }
      setAttendances((cur) => {
        previous = cur.find((a) => a.event_id === eventId && a.player_id === playerId);
        const rest = cur.filter((a) => !(a.event_id === eventId && a.player_id === playerId));
        if (!status) return rest;
        return [
          ...rest,
          {
            id: previous?.id ?? `tmp-${eventId}-${playerId}`,
            event_id: eventId,
            player_id: playerId,
            status,
            reason,
            updated_at: new Date().toISOString(),
            ...extra,
          },
        ];
      });
      pendingWrites.current++;
      try {
        if (status) {
          const saved = await api.upsertAttendance(eventId, playerId, status, reason, extra);
          setAttendances((cur) =>
            cur.map((a) => (a.event_id === eventId && a.player_id === playerId ? saved : a)),
          );
        } else {
          await api.deleteAttendance(eventId, playerId);
        }
      } catch (err) {
        // Rollback
        setAttendances((cur) => {
          const rest = cur.filter((a) => !(a.event_id === eventId && a.player_id === playerId));
          return previous ? [...rest, previous] : rest;
        });
        throw err;
      } finally {
        pendingWrites.current--;
      }
    },
    [],
  );

  return { players, events, attendances, loading, error, reload, setAttendance };
}

export type ClubData = ReturnType<typeof useClubData>;
