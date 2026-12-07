import { useRef } from 'react';
import { useLang } from '../i18n.js';
import { isPravachanUnlocked, setPravachanUnlocked } from '../storage.js';

const TAPS = 5;
const WINDOW_MS = 7000;

// Admin tab for the pravachan library: locked until it is clicked (or tapped)
// TAPS times within WINDOW_MS, then it opens.
export default function PravachanTab() {
  const { t } = useLang();
  const taps = useRef([]);

  if (isPravachanUnlocked()) return <a className="chip" href="#/pravachan">{t('adminTabPravachan')}</a>;

  const tap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((x) => now - x < WINDOW_MS), now];
    if (taps.current.length < TAPS) return;
    setPravachanUnlocked();
    window.location.hash = '#/pravachan';
  };

  return (
    <button type="button" className="chip chip-locked" onClick={tap}>
      🔒 {t('adminTabPravachan')}
    </button>
  );
}
