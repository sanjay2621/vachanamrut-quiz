// Prasangs ticked for the pravachan builder (admin only). Kept in this browser with a
// snapshot of their text: [{ key, source, title, text }]
import { useEffect, useState } from 'react';

const KEY = 'vachanamrut-quiz:picks';
const EVENT = 'picks-changed';

export function getPicks() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}

export function setPicks(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function usePicks() {
  const [picks, setState] = useState(getPicks);
  useEffect(() => {
    const on = () => setState(getPicks());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener('storage', on);
    };
  }, []);
  return picks;
}
