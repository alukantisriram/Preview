const configuredApiBaseUrl = import.meta.env.VITE_API_URL?.trim();

export const API_BASE_URL =
  (configuredApiBaseUrl && configuredApiBaseUrl.length > 0
    ? configuredApiBaseUrl
    : '/api'
  ).replace(/\/+$/, '');

export function buildApiUrl(path: string) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

// When true, the builder calls /test/build and /test/chat, which replay stored responses
// instead of calling OpenAI (see server/fixtures). Set VITE_USE_TEST_API=true in .env.local.
export const USE_TEST_API = import.meta.env.VITE_USE_TEST_API === 'true';

export function generationPath(path: '/build' | '/chat') {
  return USE_TEST_API ? `/test${path}` : path;
}
