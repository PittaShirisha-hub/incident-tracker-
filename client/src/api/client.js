// Shared fetch wrapper: adds the sign-in token, turns failures into Errors, and reports expired sessions.
const TOKEN_KEY = 'it.token';

let token = null;
try {
  token = localStorage.getItem(TOKEN_KEY);
} catch {
  /* storage can be blocked; the session then lasts until the tab closes */
}
let unauthorizedHandler = () => {};

export const getToken = () => token;
export function setToken(value) {
  token = value;
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}
export const onUnauthorized = (fn) => {
  unauthorizedHandler = fn;
};

// Errors carry `.status` and `.details` (the server's list of validation messages).
function makeError(message, details = [], status = 0) {
  const err = new Error(message);
  err.details = details;
  err.status = status;
  return err;
}

async function send(path, options) {
  try {
    return await fetch(`/api${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw makeError('Cannot reach the server. Is the API running?');
  }
}

async function fail(res) {
  const data = await res.json().catch(() => ({}));
  // A 401 while holding a token means the session expired (or the account was removed).
  if (res.status === 401 && token) unauthorizedHandler();
  return makeError(data.message || 'Something went wrong', data.errors || [], res.status);
}

export async function request(path, options = {}) {
  const res = await send(path, options);
  if (!res.ok) throw await fail(res);
  return res.json().catch(() => ({}));
}

// Downloads a file through fetch so the Authorization header can be sent, then saves it.
export async function download(path, fallbackName) {
  const res = await send(path, {});
  if (!res.ok) throw await fail(res);
  const disposition = res.headers.get('Content-Disposition') || '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
