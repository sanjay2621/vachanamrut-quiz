import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';
import PickBox from './PickBox.jsx';
import { Highlightable } from './Highlights.jsx';

// Sub-tabs of Prapti no Vichar that list quotes in sections: #/prapti/krutarth (prapti-krutarth.json, by guru)
// and #/prapti/harililamrut (prapti-harililamrut.json, by theme).
// An item is a plain string, { text, ref } or a Sanskrit verse { sa, text, ref }. Gujarati in both languages.
export default function PraptiQuotes({ file }) {
  const { t } = useLang();
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/data/${file}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && setData(d || { sections: [] }))
      .catch(() => !cancelled && setData({ sections: [] }));
    return () => {
      cancelled = true;
    };
  }, [file]);

  if (!data) return <div className="center-msg">{t('loading')}</div>;

  return (
    <Highlightable id={file} title={data.sections[0]?.title || file}>
      {data.sections.map((s, si) => (
    <section key={s.title} className="prasang prapti-block">
      <h2 className="prapti-h">{s.title}</h2>
      {s.items.map((it, i) => {
        const o = typeof it === 'string' ? { text: it } : it;
        return (
          <blockquote key={i} className="prapti-quote">
            <PickBox
              pick={{
                key: `${file}-${si}-${i}`,
                source: [`${t('praptiTabKrutarth')}: ${s.title}`, o.ref].filter(Boolean).join(', '),
                title: s.title,
                text: [o.sa, o.text].filter(Boolean).join('\n'),
              }}
            />
            {o.sa && <p className="prapti-sa">{o.sa}</p>}
            <p>{o.text}</p>
            {o.ref && <p className="prapti-source">{o.ref}</p>}
          </blockquote>
        );
      })}
    </section>
      ))}
      {data.source && <p className="prapti-source">{t('praptiSource')} {data.source}</p>}
    </Highlightable>
  );
}
