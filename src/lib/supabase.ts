import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient<any, any, "tactica"> | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      db: { schema: 'tactica' },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

// One sign-in at a time: a click during the first page load used to start a second anonymous
// sign-in, splitting the player into two users (the room's host wasn't "you").
let pendingSession: Promise<string> | null = null;

export function ensureAnonSession(): Promise<string> {
  pendingSession ??= signInOnce().finally(() => {
    pendingSession = null;
  });
  return pendingSession;
}

async function signInOnce(): Promise<string> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) throw sessionErr;
  if (sessionData.session?.user) {
    return sessionData.session.user.id;
  }

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) {
    throw new Error(
      error?.message ??
        'Anonymous sign-in failed. Make sure "Allow anonymous sign-ins" is enabled in Supabase Auth settings.',
    );
  }
  return data.user.id;
}
