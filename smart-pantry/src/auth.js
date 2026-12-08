import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { api, setToken } from './api';

// Only the opaque session token + public profile are stored; never the password.
const KEY = 'smartPantry.session';

// expo-secure-store has no web support, so the web preview uses localStorage (less secure; fine for development).
const storage = Platform.OS === 'web'
  ? {
      get: async (k) => globalThis.localStorage?.getItem(k) ?? null,
      set: async (k, v) => globalThis.localStorage?.setItem(k, v),
      del: async (k) => globalThis.localStorage?.removeItem(k),
    }
  : { get: SecureStore.getItemAsync, set: SecureStore.setItemAsync, del: SecureStore.deleteItemAsync };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Same rules as the backend, checked first so the user gets instant feedback.
export function validateAuth({ mode, name, email, password }) {
  if (mode === 'signup' && !name.trim()) return 'Please enter your name.';
  if (!EMAIL_RE.test(email.trim())) return 'Please enter a valid email address.';
  if (mode === 'signup' && password.length < 8) return 'Password must be at least 8 characters.';
  if (!password) return 'Please enter your password.';
  return null;
}

async function save(session) {
  setToken(session.token);
  await storage.set(KEY, JSON.stringify(session));
  return session.user;
}

export async function signIn(email, password) {
  return save(await api('/auth/login', { method: 'POST', body: { email: email.trim(), password } }));
}

export async function signUp(name, email, password) {
  return save(await api('/auth/register', { method: 'POST', body: { name: name.trim(), email: email.trim(), password } }));
}

export async function clearSession() {
  setToken(null);
  await storage.del(KEY);
}

export async function signOut() {
  try {
    await api('/auth/logout', { method: 'POST' });
  } catch {
    // Offline or already expired: still sign out on this device.
  }
  await clearSession();
}

// Called on app start. Returns the signed-in user, or null if the user must sign in.
export async function restoreSession() {
  let session;
  try {
    session = JSON.parse(await storage.get(KEY));
  } catch {
    session = null;
  }
  if (!session?.token) return null;

  setToken(session.token);
  try {
    const { user } = await api('/auth/me');
    await storage.set(KEY, JSON.stringify({ ...session, user }));
    return user;
  } catch (err) {
    if (err.status === 401) {
      await clearSession();
      return null;
    }
    return session.user; // server unreachable: stay signed in with the cached profile
  }
}
