import { useSyncExternalStore } from 'react';

const KEY = 'it.theme';

// index.html sets data-theme before the page paints; this mirrors it so React and CSS agree.
function initial() {
  const set = document.documentElement.dataset.theme;
  if (set === 'dark' || set === 'light') return set;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let current = initial();
document.documentElement.dataset.theme = current;
const listeners = new Set();

export function setTheme(theme) {
  current = theme;
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn());
}
export const toggleTheme = () => setTheme(current === 'dark' ? 'light' : 'dark');

export function useTheme() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current
  );
}
