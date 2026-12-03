import { createClient } from '@supabase/supabase-js';
import { publicAuthConfig } from './config.mjs';

const config = publicAuthConfig(import.meta.env);
export const auth = config ? createClient(config.url, config.key, {
  auth: {
    storageKey: 'fameverse-pwa2-auth',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
}) : null;
