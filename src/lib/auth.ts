/** Anmeldung über Supabase Auth (E-Mail + Passwort). */
import { supabase } from './supabase';
import type { Player, PlayerRole, Squad, StaffFunction } from './types';

function sb() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert');
  return supabase;
}

/** Supabase-Fehlermeldungen auf Deutsch */
export function authError(err: unknown): string {
  const m = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
  const l = m.toLowerCase();
  if (l.includes('invalid login credentials')) return 'E-Mail oder Passwort ist falsch.';
  if (l.includes('email not confirmed')) return 'Deine E-Mail-Adresse ist noch nicht bestätigt. Schau in dein Postfach.';
  if (l.includes('already registered') || l.includes('already been registered')) return 'Mit dieser E-Mail gibt es schon ein Konto. Bitte anmelden.';
  if (l.includes('password should be') || l.includes('weak password')) return 'Das Passwort ist zu kurz (mindestens 8 Zeichen).';
  if (l.includes('unable to validate email') || l.includes('invalid format') || l.includes('email address') && l.includes('invalid')) return 'Bitte eine gültige E-Mail-Adresse eingeben.';
  if (l.includes('rate limit') || l.includes('too many') || l.includes('security purposes')) return 'Zu viele Versuche. Bitte in ein paar Minuten nochmal probieren.';
  if (l.includes('falscher team-code')) return 'Der Team-Code stimmt nicht. Frag in der Mannschaftsgruppe nach dem Einladungslink.';
  if (l.includes('vor- und nachnamen')) return 'Bitte Vor- und Nachnamen angeben.';
  if (l.includes('failed to fetch') || l.includes('network')) return 'Keine Verbindung. Bitte Internet prüfen.';
  if (l.includes('could not find the function') || l.includes('join_team') || l.includes('schema cache')) return 'Die Anmeldung wird gerade eingerichtet. Bitte in ein paar Minuten nochmal versuchen.';
  return m;
}

export async function signIn(email: string, password: string) {
  const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Gibt true zurück, wenn direkt eine Sitzung besteht (keine E-Mail-Bestätigung nötig). */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await sb().auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: window.location.origin },
  });
  if (error) throw error;
  // Bei aktiver E-Mail-Bestätigung meldet Supabase ein bestehendes Konto nur über leere identities
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    throw new Error('User already registered');
  }
  return !!data.session;
}

export async function signOut() {
  await sb().auth.signOut();
}

export async function sendPasswordReset(email: string) {
  const { error } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await sb().auth.updateUser({ password });
  if (error) throw error;
}

export async function fetchMyPlayer(userId: string): Promise<Player | null> {
  const { data, error } = await sb().from('players').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data as Player | null;
}

export async function joinTeam(p: { name: string; role: PlayerRole; fn: StaffFunction | null; squads: Squad[]; code: string }): Promise<Player> {
  const args = { p_name: p.name, p_role: p.role, p_squads: p.squads, p_code: p.code };
  let res = await sb().rpc('join_team', { ...args, p_function: p.fn });
  // Datenbank noch ohne Update 7: ohne Funktion registrieren
  if (res.error?.code === 'PGRST202') res = await sb().rpc('join_team', args);
  if (res.error) throw res.error;
  return res.data as Player;
}

export async function teamCodeRequired(): Promise<boolean> {
  const { data, error } = await sb().rpc('team_code_required');
  if (error) return true;
  return !!data;
}

// Einladungs-Code aus dem Link (?code=...) merken
const INVITE_KEY = 'sge-invite-code';
export function readInviteCode(): string {
  const url = new URL(window.location.href);
  const fromUrl = url.searchParams.get('code');
  if (fromUrl) {
    localStorage.setItem(INVITE_KEY, fromUrl);
    url.searchParams.delete('code');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    return fromUrl;
  }
  return localStorage.getItem(INVITE_KEY) ?? '';
}
export const clearInviteCode = () => localStorage.removeItem(INVITE_KEY);

export const inviteLink = (code: string) => `${window.location.origin}/?code=${encodeURIComponent(code.trim())}`;

// Bei aktiver E-Mail-Bestätigung: Profilangaben bis zur ersten Anmeldung merken
const PENDING_KEY = 'sge-pending-profile';
export type PendingProfile = { name: string; role: PlayerRole; fn?: StaffFunction | null; squads: Squad[] };
export const savePendingProfile = (p: PendingProfile) => localStorage.setItem(PENDING_KEY, JSON.stringify(p));
export function loadPendingProfile(): PendingProfile | null {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null');
  } catch {
    return null;
  }
}
export const clearPendingProfile = () => localStorage.removeItem(PENDING_KEY);
