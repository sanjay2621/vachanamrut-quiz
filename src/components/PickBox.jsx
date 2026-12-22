import { useLang } from '../i18n.js';
import { isAdminUnlocked, isPravachanUnlocked } from '../storage.js';
import { getPicks, setPicks, usePicks } from '../picks.js';
import { CODE_HASH } from './Admin.jsx';

// "Use in a pravachan" tick box shown with a prasang, for the unlocked admin only
export default function PickBox({ pick }) {
  const { t } = useLang();
  const picks = usePicks();
  if (!isAdminUnlocked(CODE_HASH) || !isPravachanUnlocked('builder')) return null;
  const on = picks.some((p) => p.key === pick.key);
  const toggle = () => setPicks(on ? getPicks().filter((p) => p.key !== pick.key) : [...getPicks(), pick]);
  return (
    <label className={on ? 'pickbox on' : 'pickbox'}>
      <input type="checkbox" checked={on} onChange={toggle} />
      {t('pickPrasang')}
    </label>
  );
}

// Floating bar with the number of picked prasangs, linking to the builder
export function PickBar({ page, arg }) {
  const { t, num } = useLang();
  const picks = usePicks();
  if (!picks.length || !isAdminUnlocked(CODE_HASH) || !isPravachanUnlocked('builder') || (page === 'enabledisablequizes' && arg === 'builder')) return null;
  return (
    <div className="pickbar">
      <span>{t('pickCount', { n: num(picks.length) })}</span>
      <a className="btn btn-primary" href="#/enabledisablequizes/builder">{t('pickMake')}</a>
    </div>
  );
}
