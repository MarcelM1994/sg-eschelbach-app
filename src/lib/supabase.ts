import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config, isDemoMode } from '../config';

export const supabase: SupabaseClient | null = isDemoMode
  ? null
  : createClient(config.supabaseUrl!, config.supabaseAnonKey!, {
      auth: { persistSession: false },
    });

export const SOCIAL_BUCKET = 'social-media';
