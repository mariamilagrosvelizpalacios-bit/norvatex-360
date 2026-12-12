// NORVATEX 360 V2.0
// Conexion centralizada con Supabase

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const SUPABASE_URL =
  'https://ogbmjoqlqoxsjhrtwwro.supabase.co';

const SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_GxCdThTXJ8bXYTJifb3Pqg_UWi6qgBy';

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);
