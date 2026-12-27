import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config, isDemoMode } from '../config';

export const supabase: SupabaseClient | null = isDemoMode
  ? null
  : createClient(config.supabaseUrl!, config.supabaseAnonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'sge-auth' },
    });

export const SOCIAL_BUCKET = 'social-media';
