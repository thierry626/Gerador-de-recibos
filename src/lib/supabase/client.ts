import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  // Keep Next.js static prerendering safe when Vercel env vars are not configured.
  // The page renders a configuration message instead of throwing during build.
  if (!url || !key) return null;

  return createBrowserClient(url, key);
}
