// Names under which the game keeps things in the browser.
const NAME = 'vilaluna', BEFORE = 'virelune';

/** The key for something that is kept. What was kept while the game still had its first name moves over. */
export const storageKey = (what: 'forest' | 'settings' | 'quality' | 'open' | 'trying' | 'heavy'): string => {
  const key = `${NAME}.${what}`, old = `${BEFORE}.${what}`;
  try {
    const kept = localStorage.getItem(old);
    if (kept !== null) {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, kept);
      localStorage.removeItem(old);
    }
  } catch { /* private mode: nothing is kept */ }
  return key;
};
