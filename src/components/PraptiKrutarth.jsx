import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';

// #/prapti/krutarth: "કૃતાર્થપણાના વચનો" (public/data/prapti-krutarth.json), quotes grouped by guru.
// An item is a plain string, { text, ref } or a Sanskrit verse { sa, text, ref }. Gujarati in both languages.
export default function PraptiKrutarth() {
  const { t } = useLang();
  const [data, setData] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/data/prapti-krutarth.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && setData(d || { sections: [] }))
      .catch(() => !cancelled && setData({ sections: [] }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) return <div className="center-msg">{t('loading')}</div>;

  return data.sections.map((s) => (
    <section key={s.title} className="prasang prapti-block">
      <h2 className="prapti-h">{s.title}</h2>
      {s.items.map((it, i) => {
        const o = typeof it === 'string' ? { text: it } : it;
        return (
          <blockquote key={i} className="prapti-quote">
            {o.sa && <p className="prapti-sa">{o.sa}</p>}
            <p>{o.text}</p>
            {o.ref && <p className="prapti-source">{o.ref}</p>}
          </blockquote>
        );
      })}
    </section>
  ));
}
