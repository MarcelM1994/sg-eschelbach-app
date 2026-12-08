const env = import.meta.env;

export const config = {
  clubName: 'SG 2000 Eschelbach',
  clubShortName: 'SG Eschelbach',
  /** Teil des Vereinsnamens, an dem beim fussball.de-Import Heimspiele erkannt werden */
  clubMatchKeyword: 'Eschelbach',
  homeGround: 'Sportplatz Eschelbach, Eichtersheimer Str. 5, 74889 Sinsheim-Eschelbach',
  timeZone: 'Europe/Berlin',
  /** Treffpunkt vor Anpfiff bei Spielen (Minuten) */
  meetMinutesBeforeMatch: 75,
  /** Treffpunkt vor Trainingsbeginn (Minuten) */
  meetMinutesBeforeTraining: 15,
  /** Vereinsfarben für Grafiken (Social-Media-Studio). Bei Bedarf anpassen. */
  colors: {
    primary: '#1e3a8a',
    primaryDark: '#0f1d4a',
    accent: '#3b82f6',
    highlight: '#facc15',
    text: '#ffffff',
  },
  defaultHashtags: '#SGEschelbach #SG2000Eschelbach #Eschelbach #Sinsheim #Kreisliga #Amateurfussball #Fussball',
  supabaseUrl: env.VITE_SUPABASE_URL as string | undefined,
  supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY as string | undefined,
  adminPin: (env.VITE_ADMIN_PIN as string | undefined) || '',
  requireReasonForMatchAbsence: (env.VITE_REQUIRE_REASON_FOR_MATCH_ABSENCE ?? 'true') !== 'false',
};

/** Ohne Supabase-Konfiguration läuft die App im Demo-Modus (Daten im localStorage). */
export const isDemoMode = !config.supabaseUrl || !config.supabaseAnonKey;

/** Im Demo-Modus ohne gesetzten PIN gilt "2000". */
export const effectiveAdminPin = config.adminPin || (isDemoMode ? '2000' : '');
