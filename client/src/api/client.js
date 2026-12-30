export class ApiError extends Error {
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let onSignedOut = () => {};
export const setSignedOutHandler = (handler) => { onSignedOut = handler; };

/** Builds a query string, leaving out empty values. */
export const withQuery = (path, params = {}) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return search.size ? `${path}?${search}` : path;
};

async function request(method, path, body, signal) {
  let response;
  try {
    response = await fetch(`/api${path}`, { method, signal, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) onSignedOut();
    throw new ApiError(response.status, data.message || 'Something went wrong', data.details);
  }
  return data;
}

export const api = {
  get: (path, params, signal) => request('GET', withQuery(path, params), undefined, signal),
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body = {}) => request('PUT', path, body),
  delete: (path) => request('DELETE', path),
};
