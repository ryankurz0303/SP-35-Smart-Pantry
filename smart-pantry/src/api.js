import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Dev default: the backend runs on the same computer as the Expo dev server, port 3000.
// Web: the host the page was opened from (works from other computers too). Native: the dev server's LAN IP (hostUri).
// Web production build (`npm run build:web`) is served by the backend itself, so it uses the page's own origin.
// Override with EXPO_PUBLIC_API_URL.
const devHost = Platform.OS === 'web' ? globalThis.location?.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'web' && !__DEV__ ? globalThis.location.origin : `http://${devHost || 'localhost'}:3000`);

const TIMEOUT_MS = 10000;

let token = null;
let onUnauthorized = () => {};

export const setToken = (t) => { token = t; };
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status; // 0 = network failure / timeout
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(`Can't reach the server (${API_URL}). Check your connection and that the backend is running.`, 0);
  } finally {
    clearTimeout(timer);
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized(); // stored session expired or was revoked
    throw new ApiError(data?.error?.message || `Request failed (${res.status}).`, res.status);
  }
  return data;
}
