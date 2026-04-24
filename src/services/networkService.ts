const IP_API_URL          = 'https://api.ipify.org?format=json';
const IP_FETCH_TIMEOUT_MS = 3000;

let _cachedIP: string | null = null;

/**
 * Fetches the client's public IP via a public API.
 * - Caches the result in-memory (module scope) so subsequent calls are instant.
 * - Hard timeout of IP_FETCH_TIMEOUT_MS; returns 'Unknown IP' on any failure.
 * - NEVER throws — safe to call from log writes without try-catch at the call site.
 */
export async function fetchUserIP(): Promise<string> {
  if (_cachedIP !== null) return _cachedIP;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), IP_FETCH_TIMEOUT_MS);
    const res  = await fetch(IP_API_URL, { signal: controller.signal });
    clearTimeout(timer);
    const data: { ip?: string } = await res.json();
    _cachedIP = data.ip || 'Unknown IP';
    return _cachedIP;
  } catch {
    return 'Unknown IP';
  }
}
