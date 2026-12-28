import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';
import PickBox from './PickBox.jsx';
import { Highlightable } from './Highlights.jsx';

// #/prapti/guide: the "પ્રાપ્તિનો વિચાર" booklet (public/data/prapti-guide.json). Its charts
// are nested lists ({ t, c: [children] }). Gujarati in both languages.
const Tree = ({ nodes }) => (
  <ul>
    {nodes.map((n) => (
      <li key={n.t}>
        <span>{n.t}</span>
        {n.c && <Tree nodes={n.c} />}
      </li>
    ))}
  </ul>
);

export default function PraptiGuide() {
  const { t } = useLang();
  const [guide, setGuide] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/data/prapti-guide.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && setGuide(d || { blocks: [] }))
      .catch(() => !cancelled && setGuide({ blocks: [] }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!guide) return <div className="center-msg">{t('loading')}</div>;

  return (
    <Highlightable id="prapti-guide" title={t('praptiTabGuide')}>
      {guide.blocks.map((b, i) => {
        if (b.type === 'tree') {
          return (
            <section key={i} className="prapti-tree">
              <Tree nodes={b.nodes} />
            </section>
          );
        }
        return (
          <section key={i} className="prasang prapti-block">
            <h2 className="prapti-h">{b.title}</h2>
            {b.by && <p className="prapti-series">{b.by}</p>}
            <PickBox
              pick={{
                key: `prapti-guide-${i}`,
                source: [`${t('praptiTabGuide')}: ${b.title}`, b.ref].filter(Boolean).join(', '),
                title: b.title,
                text: [...(b.paras || []), ...(b.items || [])].join('\n'),
              }}
            />
            {b.paras?.map((x) => <p key={x}>{x}</p>)}
            {b.items && <ul className="vichar-list">{b.items.map((x) => <li key={x}>{x}</li>)}</ul>}
            {b.ref && <p className="prapti-source">{b.ref}</p>}
          </section>
        );
      })}
      {guide.source && <p className="prapti-source">{t('praptiSource')} {guide.source}</p>}
    </Highlightable>
  );
}
