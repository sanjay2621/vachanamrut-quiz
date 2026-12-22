import { useLang } from '../i18n.js';
import PravachanTab from './PravachanTab.jsx';

const TABS = [
  { id: '', label: 'adminTabToggle' },
  { id: 'create', label: 'adminTabCreate' },
  { id: 'host', label: 'adminTabLive' },
  { id: 'suggestions', label: 'adminTabSuggestions' },
  { id: 'prashna', label: 'adminTabPrashna' },
  { id: 'add-prasang', label: 'adminTabPrasang' },
  { id: 'shastra', label: 'adminTabShastra' },
];

// Tab bar shared by the admin page and the pravachan library, so every tab is reachable
// from every other one. `active` is a tab id, or 'pravachan' on the library page.
export default function AdminTabs({ active = '' }) {
  const { t } = useLang();
  return (
    <nav className="chips admin-tabs" aria-label={t('adminTitle')}>
      {TABS.map((x) => (
        <a key={x.id} className={active === x.id ? 'chip on' : 'chip'} href={`#/enabledisablequizes${x.id ? `/${x.id}` : ''}`}>
          {t(x.label)}
        </a>
      ))}
      <PravachanTab to="#/enabledisablequizes/builder" label="adminTabBuilder" which="builder" active={active === 'builder'} />
      {active === 'pravachan' ? <a className="chip on" href="#/pravachan">{t('adminTabPravachan')}</a> : <PravachanTab />}
    </nav>
  );
}
