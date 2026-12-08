// An Error the central errorHandler turns into a JSON response with this status.
export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.expose = true; // written for the user, so shown even for 5xx in production (unlike unexpected errors)
  return err;
}
