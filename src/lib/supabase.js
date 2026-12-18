import { createClient } from '@supabase/supabase-js';

const STORAGE_URL_KEY = 'motoatlas_supabase_url';
const STORAGE_ANON_KEY = 'motoatlas_supabase_anon_key';

export function parseMagicSetupFromUrl() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const setupToken = params.get('setup');
  if (!setupToken) return null;

  try {
    const decoded = JSON.parse(atob(setupToken));
    if (decoded.url && decoded.key) {
      localStorage.setItem(STORAGE_URL_KEY, decoded.url.trim());
      localStorage.setItem(STORAGE_ANON_KEY, decoded.key.trim());
      const cleanUrl = window.location.origin + window.location.pathname;
      window.history.replaceState({}, document.title, cleanUrl);
      return { url: decoded.url.trim(), key: decoded.key.trim() };
    }
  } catch (err) {
    console.error('Magic Setup Link inválido:', err);
  }
  return null;
}

export function getSupabaseConfig() {
  const fromMagic = parseMagicSetupFromUrl();
  if (fromMagic) return fromMagic;

  const url =
    localStorage.getItem(STORAGE_URL_KEY) ||
    import.meta.env.VITE_SUPABASE_URL ||
    '';
  const key =
    localStorage.getItem(STORAGE_ANON_KEY) ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    '';

  return { url: url.trim(), key: key.trim() };
}

export function saveSupabaseConfig(url, key) {
  localStorage.setItem(STORAGE_URL_KEY, url.trim());
  localStorage.setItem(STORAGE_ANON_KEY, key.trim());
  supabaseInstance = null;
}

export function generateMagicSetupLink() {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) return null;
  const payload = btoa(JSON.stringify({ url, key }));
  return `${window.location.origin}${window.location.pathname}?setup=${encodeURIComponent(payload)}`;
}

let supabaseInstance = null;

export function getSupabase() {
  if (supabaseInstance) return supabaseInstance;
  const { url, key } = getSupabaseConfig();
  if (!url || !key) return null;

  supabaseInstance = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
  return supabaseInstance;
}

export async function uploadVaultFile(tripId, file, subfolder = 'docs') {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado.');

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${tripId}/${subfolder}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage
    .from('mototour-vault')
    .upload(storagePath, file, { upsert: true });

  if (error) throw error;
  return storagePath;
}

export async function getVaultSignedUrl(storagePath, expiresInSeconds = 3600) {
  const supabase = getSupabase();
  if (!supabase || !storagePath) return null;

  const { data, error } = await supabase.storage
    .from('mototour-vault')
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error) throw error;
  return data?.signedUrl || null;
}
