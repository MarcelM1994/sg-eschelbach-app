/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_ADMIN_PIN?: string;
  readonly VITE_REQUIRE_REASON_FOR_MATCH_ABSENCE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
