import { fileURLToPath } from 'node:url';

// Load .env if present (Node's built-in loader); real environment variables win.
try {
  process.loadEnvFile();
} catch {
  // No .env file: fall back to defaults below.
}

const env = process.env;

const config = {
  env: env.NODE_ENV || 'development',
  port: Number(env.PORT) || 3000,
  host: env.HOST || '0.0.0.0',
  corsOrigins: (env.CORS_ORIGINS || 'http://localhost:8081')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || 'smart_pantry_app',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'smart_pantry',
    connectionLimit: Number(env.DB_CONNECTION_LIMIT) || 10,
  },
  // Expo web build (`npm run build:web` in smart-pantry). Served at / when it exists.
  webDistDir: env.WEB_DIST_DIR || fileURLToPath(new URL('../../../smart-pantry/dist', import.meta.url)),
  spoonacularApiKey: env.SPOONACULAR_API_KEY || '', // server-only; never sent to the app
  // Open Food Facts asks every client to identify itself as "AppName/Version (ContactEmail)".
  offUserAgent: env.OPEN_FOOD_FACTS_USER_AGENT || 'SmartPantry/1.0',
  // Production by default; https://world.openfoodfacts.net is their staging server for testing.
  offBaseUrl: env.OPEN_FOOD_FACTS_BASE_URL || 'https://world.openfoodfacts.org',
};

config.isProduction = config.env === 'production';

export default config;
