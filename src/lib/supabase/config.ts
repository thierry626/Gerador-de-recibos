/**
 * Normaliza e valida as variáveis públicas do Supabase.
 * Aceita host sem protocolo, mas sempre retorna uma URL HTTPS válida.
 */
export function getSupabaseConfig() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!rawUrl || !publishableKey) {
    throw new Error(
      'Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY na Vercel.'
    );
  }

  const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL não é uma URL válida.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL deve usar HTTPS.');
  }

  if (!parsed.hostname.endsWith('.supabase.co') && parsed.hostname !== 'localhost') {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL não corresponde a um endpoint Supabase válido.');
  }

  return {
    url: parsed.origin,
    publishableKey,
  };
}
