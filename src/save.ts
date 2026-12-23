// What the browser remembers between visits. Browsers that block storage throw, and then
// everything is only remembered until the page closes.

/** Null if there is nothing saved, or nothing that makes sense. */
export function load(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Remembered until the page closes.
  }
}

export function forget(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing was saved.
  }
}
