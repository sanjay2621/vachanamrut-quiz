import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';

const DOCS = [
  { id: 'akshar-vachanamrut', label: 'shastraVachanamrut' },
  { id: 'akshar-other', label: 'shastraOther' },
];

// Admin tab: the Akshar–Purushottam reference documents, read on screen only. They are shown
// as page text (not PDF files) and printing is switched off in styles.css.
export default function Shastra() {
  const { t } = useLang();
  const [id, setId] = useState(DOCS[0].id);
  const [doc, setDoc] = useState(null);

  useEffect(() => {
    let off = false;
    setDoc(null);
    fetch(`/data/shastra/${id}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !off && setDoc(d || { html: '' }))
      .catch(() => !off && setDoc({ html: '' }));
    return () => {
      off = true;
    };
  }, [id]);

  return (
    <div className="shastra">
      <nav className="chips">
        {DOCS.map((d) => (
          <button key={d.id} type="button" className={id === d.id ? 'chip on' : 'chip'} onClick={() => setId(d.id)}>
            {t(d.label)}
          </button>
        ))}
      </nav>
      {!doc ? (
        <div className="center-msg">{t('loading')}</div>
      ) : (
        <article className="shastra-doc" onContextMenu={(e) => e.preventDefault()} dangerouslySetInnerHTML={{ __html: doc.html }} />
      )}
    </div>
  );
}
