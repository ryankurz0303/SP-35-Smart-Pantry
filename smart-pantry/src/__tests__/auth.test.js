// In-memory stand-in for the device keychain; lives on globalThis so it survives a simulated app restart.
jest.mock('expo-secure-store', () => {
  const store = (globalThis.mockSecureStore ??= new Map()); // factory re-runs on each startApp()
  return {
    getItemAsync: jest.fn(async (k) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k, v) => { store.set(k, v); }),
    deleteItemAsync: jest.fn(async (k) => { store.delete(k); }),
  };
});

const KEY = 'smartPantry.session';
const user = { id: 7, email: 'alex@example.com', name: 'Alex' };

// Fresh copies of auth/api = a cold app start: in-memory token gone, SecureStore kept.
function startApp() {
  let mods;
  jest.isolateModules(() => {
    mods = { auth: require('../auth'), api: require('../api') };
  });
  return mods;
}

const reply = (status, body) => Promise.resolve({ ok: status < 400, status, json: async () => body });
const lastCall = () => {
  const [url, init] = fetch.mock.calls.at(-1);
  return { url, init, body: init.body && JSON.parse(init.body) };
};

beforeEach(() => {
  globalThis.mockSecureStore.clear();
  global.fetch = jest.fn();
});

describe('validateAuth', () => {
  const { auth } = startApp();
  it('checks name, email and password length for sign-up', () => {
    expect(auth.validateAuth({ mode: 'signup', name: ' ', email: 'a@b.co', password: 'longenough' })).toMatch(/name/);
    expect(auth.validateAuth({ mode: 'signup', name: 'A', email: 'nope', password: 'longenough' })).toMatch(/email/);
    expect(auth.validateAuth({ mode: 'signup', name: 'A', email: 'a@b.co', password: 'short' })).toMatch(/8 characters/);
    expect(auth.validateAuth({ mode: 'signup', name: 'A', email: 'a@b.co', password: 'longenough' })).toBeNull();
  });
  it('only needs email and password for sign-in', () => {
    expect(auth.validateAuth({ mode: 'signin', name: '', email: 'a@b.co', password: '' })).toMatch(/password/);
    expect(auth.validateAuth({ mode: 'signin', name: '', email: 'a@b.co', password: 'x' })).toBeNull();
  });
});

test('registration stores the session token in SecureStore, never the password', async () => {
  const { auth } = startApp();
  fetch.mockReturnValueOnce(reply(201, { token: 'tok-1', user }));

  await expect(auth.signUp(' Alex ', ' alex@example.com ', 'supersecret1')).resolves.toEqual(user);

  const call = lastCall();
  expect(call.url).toMatch(/\/api\/auth\/register$/);
  expect(call.body).toEqual({ name: 'Alex', email: 'alex@example.com', password: 'supersecret1' });
  const stored = globalThis.mockSecureStore.get(KEY);
  expect(JSON.parse(stored)).toEqual({ token: 'tok-1', user });
  expect(stored).not.toContain('supersecret1');
});

test('invalid credentials show the server message and store nothing', async () => {
  const { auth } = startApp();
  fetch.mockReturnValueOnce(reply(401, { error: { message: 'Invalid email or password.' } }));

  await expect(auth.signIn('alex@example.com', 'wrong')).rejects.toThrow('Invalid email or password.');
  expect(globalThis.mockSecureStore.has(KEY)).toBe(false);
});

test('successful login sends the token on later requests', async () => {
  const { auth, api } = startApp();
  fetch.mockReturnValueOnce(reply(200, { token: 'tok-2', user }));
  await auth.signIn('alex@example.com', 'supersecret1');

  fetch.mockReturnValueOnce(reply(200, { items: [] }));
  await api.api('/pantry');
  expect(lastCall().init.headers.Authorization).toBe('Bearer tok-2');
});

test('restarting the app restores the session from SecureStore', async () => {
  fetch.mockReturnValueOnce(reply(200, { token: 'tok-3', user }));
  await startApp().auth.signIn('alex@example.com', 'supersecret1');

  const { auth } = startApp(); // restart
  fetch.mockReturnValueOnce(reply(200, { user: { ...user, name: 'Alex B' } }));
  await expect(auth.restoreSession()).resolves.toEqual({ ...user, name: 'Alex B' });
  expect(lastCall().url).toMatch(/\/api\/auth\/me$/);
  expect(lastCall().init.headers.Authorization).toBe('Bearer tok-3');
});

test('restarting with a revoked/expired token goes back to login and clears storage', async () => {
  globalThis.mockSecureStore.set(KEY, JSON.stringify({ token: 'old', user }));
  const { auth, api } = startApp();
  const onUnauthorized = jest.fn();
  api.setUnauthorizedHandler(onUnauthorized);
  fetch.mockReturnValueOnce(reply(401, { error: { message: 'Your session has expired.' } }));

  await expect(auth.restoreSession()).resolves.toBeNull();
  expect(globalThis.mockSecureStore.has(KEY)).toBe(false);
  expect(onUnauthorized).toHaveBeenCalled();
});

test('restarting while offline keeps the user signed in with the cached profile', async () => {
  globalThis.mockSecureStore.set(KEY, JSON.stringify({ token: 'tok', user }));
  const { auth } = startApp();
  fetch.mockRejectedValueOnce(new TypeError('Network request failed'));

  await expect(auth.restoreSession()).resolves.toEqual(user);
});

test('restarting with no saved session shows login without calling the server', async () => {
  await expect(startApp().auth.restoreSession()).resolves.toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

test('logout revokes the token on the server and clears it from the device', async () => {
  fetch.mockReturnValueOnce(reply(200, { token: 'tok-4', user }));
  const { auth } = startApp();
  await auth.signIn('alex@example.com', 'supersecret1');

  fetch.mockReturnValueOnce(reply(204, null));
  await auth.signOut();
  expect(lastCall().url).toMatch(/\/api\/auth\/logout$/);
  expect(lastCall().init.headers.Authorization).toBe('Bearer tok-4');
  expect(globalThis.mockSecureStore.has(KEY)).toBe(false);

  // ...and the next app start lands on the login screen.
  fetch.mockClear();
  await expect(startApp().auth.restoreSession()).resolves.toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

test('logout still clears the device when the server is unreachable', async () => {
  globalThis.mockSecureStore.set(KEY, JSON.stringify({ token: 'tok', user }));
  const { auth } = startApp();
  fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
  await auth.signOut();
  expect(globalThis.mockSecureStore.has(KEY)).toBe(false);
});
