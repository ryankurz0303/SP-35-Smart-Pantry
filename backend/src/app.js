import express from 'express';
import cors from 'cors';
import config from './config/index.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { httpError } from './utils/httpError.js';

const app = express();

app.disable('x-powered-by');
// Behind a reverse proxy or tunnel on the same machine, trust its X-Forwarded-For so rate limits are per visitor.
app.set('trust proxy', 'loopback');

const sameHost = (origin, req) => {
  try {
    return new URL(origin).host === req.get('host');
  } catch {
    return false;
  }
};

app.use(
  cors((req, callback) => {
    // Native iOS/Android requests carry no Origin header; the web build served by this server is same-origin;
    // any other browser origin (the Expo web dev server) must be listed in CORS_ORIGINS.
    const origin = req.get('origin');
    if (!origin || sameHost(origin, req) || config.corsOrigins.includes(origin)) return callback(null, { origin: true });
    callback(httpError(403, `Origin ${origin} not allowed by CORS`));
  }),
);
app.use(express.json({ limit: '1mb' }));

app.use('/api', routes);
app.use(express.static(config.webDistDir));

app.use(notFound);
app.use(errorHandler);

export default app;
