import { useLang } from '../i18n.js';

// Sub-tabs of the પ્રસંગ section: prasangs added by subject, and the Adhiveshan 2025 prasangs
export default function PrasangTabs({ active }) {
  const { t } = useLang();
  return (
    <nav className="chips prasang-tabs">
      <a className={active === 'subject' ? 'chip on' : 'chip'} href="#/prasang">{t('prasangTabSubject')}</a>
      <a className={active === 'adhiveshan' ? 'chip on' : 'chip'} href="#/adhiveshan">{t('sectionAdhiveshan')}</a>
    </nav>
  );
}
