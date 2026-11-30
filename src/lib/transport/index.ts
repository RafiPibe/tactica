import { isSupabaseConfigured } from '@/lib/supabase';
import { LocalGameTransport } from './localTransport';
import { SupabaseGameTransport } from './supabaseTransport';
import type { GameTransport } from './types';

export * from './types';

let activeTransport: GameTransport | null = null;

export function getGameTransport(): GameTransport {
  if (!activeTransport) {
    activeTransport = isSupabaseConfigured
      ? new SupabaseGameTransport()
      : new LocalGameTransport();
  }
  return activeTransport;
}
