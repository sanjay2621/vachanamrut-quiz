import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';
import { getGeminiKey, setGeminiKey } from '../storage.js';
import { setPicks, usePicks } from '../picks.js';
import { keywords, findRefs, compose, assemble } from '../pravachanAI.js';
import { ghRead, ghWrite } from './Admin.jsx';

// Admin tab #/enabledisablequizes/builder: a pravachan from the ticked prasangs.
// Publishing appends it to public/data/pravachan-made.json (shown in the pravachan library).
const PATH = 'public/data/pravachan-made.json';
const DRAFT = 'vachanamrut-quiz:builder-draft';
const EMPTY = { pravachans: [] };

const readDraft = () => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT)) || {};
  } catch {
    return {};
  }
};

const move = (list, i, by) => {
  const next = [...list];
  [next[i], next[i + by]] = [next[i + by], next[i]];
  return next;
};

export default function Builder({ token }) {
  const { t, num } = useLang();
  const picks = usePicks();
  const [draft, setDraft] = useState(() => ({ topic: '', blocks: null, refs: [], extras: [], ...readDraft() }));
  const [key, setKey] = useState(getGeminiKey);
  const [keyInput, setKeyInput] = useState('');
  const [status, setStatus] = useState(null);
  const busy = status?.kind === 'busy';
  const { topic, blocks, refs, extras } = draft;
  const patch = (x) => setDraft((d) => ({ ...d, ...x }));

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT, JSON.stringify(draft));
    } catch {
      /* ignore */
    }
  }, [draft]);

  const make = async () => {
    if (blocks && !window.confirm(t('builderRemake'))) return;
    try {
      setStatus({ kind: 'busy', msg: t('builderFinding') });
      const found = await findRefs(await keywords(key, topic.trim()));
      setStatus({ kind: 'busy', msg: t('builderWriting') });
      const j = await compose(key, topic.trim(), picks, found);
      patch({ blocks: assemble(j, picks, found), refs: found, extras: j.extras || [] });
      setStatus({ kind: 'ok', msg: t('builderCheck') });
    } catch (e) {
      setStatus({ kind: 'err', msg: t('builderFail', { e: e.message }) });
    }
  };

  // Added blocks go just before સમાપન
  const insert = (block) => {
    const at = blocks.findIndex((b) => b.type === 'h' && b.text === 'સમાપન');
    const i = at < 0 ? blocks.length : at;
    patch({ blocks: [...blocks.slice(0, i), block, ...blocks.slice(i)] });
  };
  const edit = (i, text) => patch({ blocks: blocks.map((b, k) => (k === i ? { ...b, text } : b)) });

  const publish = async () => {
    if (!token) {
      setStatus({ kind: 'err', msg: t('adminNeedToken') });
      return;
    }
    if (!window.confirm(t('builderPublishConfirm'))) return;
    const sections = [];
    for (const b of blocks) {
      if (b.type === 'h') sections.push({ heading: b.text, items: [] });
      else {
        if (!sections.length) sections.push({ heading: '', items: [] });
        const items = sections[sections.length - 1].items;
        if (b.type === 'prasang') items.push({ type: 'prasang', title: b.title, text: b.source ? `${b.text}\n— સંદર્ભ: ${b.source}` : b.text });
        else if (b.type === 'ref') items.push({ type: 'quote', text: `${b.text}${b.meaning ? `\n${b.meaning}` : ''}\n— ${b.ref}` });
        else if (b.text.trim()) items.push({ type: 'p', text: b.text.trim() });
      }
    }
    setStatus({ kind: 'busy', msg: t('adminSaving') });
    try {
      const { sha, config } = await ghRead(token, PATH, EMPTY);
      // Publishing the same subject again replaces that pravachan instead of adding a copy
      const clean = (x) => x.trim().replace(/\s+/g, ' ');
      const list = config.pravachans || [];
      const old = list.find((p) => clean(p.title) === clean(topic));
      if (old && !window.confirm(t('builderOverwrite'))) {
        setStatus(null);
        return;
      }
      const entry = {
        id: old?.id || `made-${Date.now().toString(36)}`,
        subject: topic.trim(),
        title: topic.trim(),
        kind: 'પ્રસંગો પરથી તૈયાર કરેલું પ્રવચન',
        date: new Date().toISOString().slice(0, 10),
        sections: sections.filter((s) => s.items.length),
      };
      const next = old
        ? list.map((p) => (p === old ? entry : p)).filter((p) => p === entry || clean(p.title) !== clean(topic))
        : [...list, entry];
      await ghWrite(token, { pravachans: next }, sha, `Pravachan: ${old ? 'update' : 'add'} (${entry.title})`, PATH);
      // Published: the next pravachan starts empty. This one stays on screen for printing
      setPicks([]);
      try {
        localStorage.removeItem(DRAFT);
      } catch {
        /* ignore */
      }
      setStatus({ kind: 'ok', msg: t('builderPublished') });
    } catch (e) {
      setStatus({ kind: 'err', msg: t('adminSaveFail', { e: e.message }) });
    }
  };

  const tools = (list, i, set) => (
    <span className="builder-tools">
      <button type="button" className="chip" disabled={!i} onClick={() => set(move(list, i, -1))} aria-label={t('builderUp')}>↑</button>
      <button type="button" className="chip" disabled={i === list.length - 1} onClick={() => set(move(list, i, 1))} aria-label={t('builderDown')}>↓</button>
      <button type="button" className="chip" onClick={() => set(list.filter((_, k) => k !== i))} aria-label={t('builderRemove')}>✕</button>
    </span>
  );
  const used = new Set((blocks || []).filter((b) => b.type === 'ref').map((b) => b.id));

  return (
    <div className="builder">
      {!key && (
        <form
          className="admin-token no-print"
          onSubmit={(e) => {
            e.preventDefault();
            setGeminiKey(keyInput.trim());
            setKey(keyInput.trim());
          }}
        >
          <label htmlFor="builder-key">{t('prasangKey')}</label>
          <p className="admin-note">
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>
          </p>
          <input id="builder-key" type="password" autoComplete="off" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
          <button className="btn btn-ghost" type="submit" disabled={!keyInput.trim()}>{t('adminTokenSave')}</button>
        </form>
      )}

      <section className="no-print">
        <h2>{t('builderPicked', { n: num(picks.length) })}</h2>
        {!picks.length && <p className="admin-note">{t('builderNoPicks')}</p>}
        {picks.map((p, i) => (
          <div key={p.key} className="admin-row">
            <span>{num(i + 1)}. <strong>{p.title}</strong> <small>{p.source}</small></span>
            {tools(picks, i, setPicks)}
          </div>
        ))}
        <label className="custom-field">
          <strong>{t('builderTopic')}</strong>
          <input value={topic} onChange={(e) => patch({ topic: e.target.value })} />
        </label>
        <div className="custom-create">
          <button type="button" className="btn btn-primary" disabled={busy || !key || !picks.length || !topic.trim()} onClick={make}>
            {t('builderMake')}
          </button>
        </div>
      </section>

      {status && <p className={`admin-status ${status.kind} no-print`}>{status.msg}</p>}

      {blocks && (
        <article className="pv builder-doc">
          <h1>{topic}</h1>
          {blocks.map((b, i) => (
            <div key={i} className="builder-block">
              <div className="no-print builder-bar">{tools(blocks, i, (next) => patch({ blocks: next }))}</div>
              {b.type === 'h' && <h2>{b.text}</h2>}
              {(b.type === 'p' || b.type === 'bridge') && (
                <>
                  <textarea className="no-print" lang="gu" spellCheck="false" rows={4} value={b.text} onChange={(e) => edit(i, e.target.value)} />
                  <p className="pv-p print-only">{b.text}</p>
                </>
              )}
              {b.type === 'prasang' && (
                <div className="pv-prasang">
                  <h3>{b.title}</h3>
                  {b.text.split('\n').map((x, k) => <p key={k}>{x}</p>)}
                  {b.source && <cite>— સંદર્ભ: {b.source}</cite>}
                </div>
              )}
              {b.type === 'ref' && (
                <blockquote className="pv-quote">
                  <p className="builder-pre">{b.text}</p>
                  {b.meaning && <p className="builder-pre">{b.meaning}</p>}
                  <cite>— {b.ref}</cite>
                </blockquote>
              )}
            </div>
          ))}
          <div className="custom-create no-print">
            <button type="button" className="btn btn-ghost" onClick={() => window.print()}>{t('builderPrint')}</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={publish}>{t('builderPublish')}</button>
          </div>
        </article>
      )}

      {blocks && (
        <section className="no-print">
          <details>
            <summary>{t('builderMoreRefs')}</summary>
            {refs.filter((r) => !used.has(r.id)).map((r) => (
              <div key={r.id} className="admin-row">
                <span><strong>{r.ref}</strong> · {r.meaning || r.text}{r.hint && <small> — {r.hint}</small>}</span>
                <button type="button" className="chip" onClick={() => insert({ type: 'ref', id: r.id, ref: r.ref, text: r.text, meaning: r.meaning })}>{t('builderAdd')}</button>
              </div>
            ))}
          </details>
          {extras.length > 0 && (
            <details>
              <summary>{t('builderExtras')}</summary>
              <p className="admin-note">{t('builderExtrasNote')}</p>
              {extras.map((x, i) => (
                <div key={i} className="admin-row">
                  <span><strong>{x.type}</strong> · {x.text}</span>
                  <button type="button" className="chip" onClick={() => { insert({ type: 'p', text: x.text }); patch({ extras: extras.filter((_, k) => k !== i) }); }}>{t('builderAdd')}</button>
                </div>
              ))}
            </details>
          )}
        </section>
      )}
    </div>
  );
}
