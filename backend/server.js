import app from './src/app.js';
import config from './src/config/index.js';
import pool from './src/db/pool.js';

// Express 5 passes listen errors (e.g. EADDRINUSE) to this callback too.
const server = app.listen(config.port, config.host, (err) => {
  if (err) {
    const hint = err.code === 'EADDRINUSE' ? ` Another process is already using port ${config.port} (is the backend already running in another terminal?).` : '';
    console.error(`Failed to start server: ${err.message}.${hint}`);
    process.exit(1);
  }
  console.log(`Smart Pantry API running at http://localhost:${config.port}/api (listening on ${config.host})`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => pool.end().finally(() => process.exit(0))));
}
