import config from '../config/index.js';

export function notFound(req, res, next) {
  const err = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.status = 404;
  next(err);
}

// Express recognises error middleware by its 4 arguments; keep `next` even though it's unused.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // express.json() sets status 400 on malformed JSON; anything without a status is a server bug.
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err.expose ? `${status} ${err.message}` : err); // full stack only for unexpected errors

  res.status(status).json({
    error: {
      message: status >= 500 && config.isProduction && !err.expose ? 'Internal server error' : err.message,
      ...(config.isProduction ? {} : { stack: err.stack }),
    },
  });
}
