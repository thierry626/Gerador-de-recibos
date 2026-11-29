import { createBrowserClient } from '@supabase/ssr';
import { getSupabaseConfig } from './config';

export function createClient() {
  try {
    const { url, publishableKey } = getSupabaseConfig();
    return createBrowserClient(url, publishableKey);
  } catch {
    // A página de login pode exibir uma mensagem de configuração sem quebrar o build.
    return null;
  }
}
