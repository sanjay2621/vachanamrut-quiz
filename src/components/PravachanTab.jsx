import { useRef } from 'react';
import { useLang } from '../i18n.js';
import { isPravachanUnlocked, setPravachanUnlocked } from '../storage.js';

const TAPS = 5;
const WINDOW_MS = 7000;

// Admin tab for the pravachan library or the builder: locked until it is clicked (or tapped)
// TAPS times within WINDOW_MS, then only that tab opens (`which` picks its own switch). `active` marks the open page.
export default function PravachanTab({ to = '#/pravachan', label = 'adminTabPravachan', which = 'library', active = false }) {
  const { t } = useLang();
  const taps = useRef([]);

  if (isPravachanUnlocked(which)) return <a className={active ? 'chip on' : 'chip'} href={to}>{t(label)}</a>;

  const tap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((x) => now - x < WINDOW_MS), now];
    if (taps.current.length < TAPS) return;
    setPravachanUnlocked(which);
    window.location.hash = to;
  };

  return (
    <button type="button" className="chip chip-locked" onClick={tap}>
      🔒 {t(label)}
    </button>
  );
}
