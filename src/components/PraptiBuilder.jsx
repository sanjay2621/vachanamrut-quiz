import { useEffect, useMemo, useState } from 'react';
import { useLang } from '../i18n.js';
import { getAdminToken } from '../storage.js';
import { ghRead, ghWrite } from './Admin.jsx';
import { loadAllPrasangs } from '../allPrasangs.js';
import { useTags, tagKey } from '../prasangTags.js';

// Admin sub-tab #/prapti/build: make the next પ્રાપ્તિનો વિચાર range from prasangs that
// are already on the site. Pick a subject, filter all prasangs by subject/topic (the
// admin's tags from prasang-tags.json plus each source's own topics) or search, pick 5,
// add a lesson per prasang and the vichar lines, then publish: the range is appended
// to public/data/prapti.json on GitHub. Prasang text is copied exactly from its source.
// The draft is kept in this browser until it is published.
const PICK = 5;
const DRAFT_KEY = 'vachanamrut-quiz:prapti-draft';
const PAGE = 40;
const GROUPS = ['adh', 'psm', 'own', 'pv', 'prapti'];

const addDays = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const norm = (s) => String(s || '').toLowerCase();
const emptyDraft = () => ({ title: '', subtitle: '', series: '', from: '', to: '', intro: '', picks: [], vichar: '', source: '' });

function readDraft() {
  try {
    return { ...emptyDraft(), ...(JSON.parse(localStorage.getItem(DRAFT_KEY)) || {}) };
  } catch {
    return emptyDraft();
  }
}

export default function PraptiBuilder() {
  const { t, num, lang } = useLang();
  const tags = useTags();
  const [all, setAll] = useState(null);
  const [draft, setDraft] = useState(readDraft);
  const [topic, setTopic] = useState('');
  const [group, setGroup] = useState('');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState(null);
  const [status, setStatus] = useState('');
  const [published, setPublished] = useState(null);

  useEffect(() => {
    loadAllPrasangs(lang).then(setAll);
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* ignore */
    }
  }, [draft]);

  // The next range starts the day after the latest one ends
  const lastTo = useMemo(() => (all?.prapti?.days || []).map((d) => d.to || d.from || d.date).sort().pop() || '', [all]);
  useEffect(() => {
    if (lastTo && !draft.from) setDraft((d) => ({ ...d, from: addDays(lastTo, 1), to: addDays(lastTo, 3) }));
  }, [lastTo, draft.from]);

  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  // Admin tags first, then the topics each source gives
  const items = useMemo(() => (all?.list || []).map((p) => ({ ...p, tags: tags?.[tagKey(p.key)] || [] })), [all, tags]);
  const topics = useMemo(() => {
    const tagCount = {};
    const srcCount = {};
    for (const p of items) {
      for (const s of p.tags) tagCount[s] = (tagCount[s] || 0) + 1;
      for (const s of p.topics) if (!p.tags.includes(s)) srcCount[s] = (srcCount[s] || 0) + 1;
    }
    const sort = (c) => Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b)).map((name) => ({ name, n: c[name] }));
    return { tagged: sort(tagCount), source: sort(srcCount) };
  }, [items]);

  const results = useMemo(() => {
    const q = norm(query.trim());
    return items.filter(
      (p) =>
        (!group || p.group === group) &&
        (!topic || p.tags.includes(topic) || p.topics.includes(topic)) &&
        (!q || norm(`${p.title} ${p.text} ${p.tags.join(' ')} ${p.topics.join(' ')}`).includes(q))
    );
  }, [items, topic, group, query]);
  useEffect(() => setShown(PAGE), [topic, group, query]);

  const picked = new Set(draft.picks.map((p) => p.key));
  const toggle = (p) =>
    setDraft((d) =>
      picked.has(p.key)
        ? { ...d, picks: d.picks.filter((x) => x.key !== p.key) }
        : d.picks.length >= PICK
          ? d
          : { ...d, picks: [...d.picks, { key: p.key, source: p.source, title: p.title, text: p.text, lesson: p.lesson || '' }] }
    );
  const setPick = (i, k, v) => setDraft((d) => ({ ...d, picks: d.picks.map((p, j) => (j === i ? { ...p, [k]: v } : p)) }));
  const move = (i, dir) =>
    setDraft((d) => {
      const picks = [...d.picks];
      const j = i + dir;
      if (j < 0 || j >= picks.length) return d;
      [picks[i], picks[j]] = [picks[j], picks[i]];
      return { ...d, picks };
    });

  const vichar = draft.vichar.split('\n').map((s) => s.trim()).filter(Boolean);
  const autoSource = [...new Set(draft.picks.map((p) => p.source))].join('; ');
  const problems = [
    !draft.title.trim() && t('pbNeedTitle'),
    draft.picks.length !== PICK && t('pbNeedPicks', { n: num(PICK) }),
    !vichar.length && t('pbNeedVichar'),
    !(draft.from && draft.to && draft.from <= draft.to) && t('pbNeedDates'),
    draft.from && lastTo && draft.from <= lastTo && t('pbOverlap', { d: lastTo }),
  ].filter(Boolean);

  const publish = async () => {
    const token = getAdminToken();
    if (!token) return setStatus(t('tagNoToken'));
    setStatus('saving');
    try {
      const day = {
        from: draft.from,
        to: draft.to,
        ...(draft.series.trim() ? { series: draft.series.trim() } : {}),
        title: draft.title.trim(),
        ...(draft.subtitle.trim() ? { subtitle: draft.subtitle.trim() } : {}),
        ...(draft.intro.trim() ? { intro: draft.intro.trim() } : {}),
        prasangs: draft.picks.map((p) => ({ title: p.title.trim(), text: p.text, ...(p.lesson.trim() ? { lesson: p.lesson.trim() } : {}) })),
        vichar,
        source: draft.source.trim() || autoSource,
      };
      const path = 'public/data/prapti.json';
      const { sha, config } = await ghRead(token, path, null);
      if (!config?.days) throw new Error('prapti.json');
      await ghWrite(token, { ...config, days: [...config.days, day] }, sha, `Prapti: add ${day.from} – ${day.to} "${day.title}" (admin builder)`, path);
      setPublished(day.from);
      setDraft(emptyDraft());
      setAll((a) => ({ ...a, prapti: { ...a.prapti, days: [...a.prapti.days, day] } }));
      setStatus('');
    } catch (e) {
      setStatus(t('tagSaveFail', { e: e.message }));
    }
  };

  if (!all) return <div className="center-msg">{t('loading')}</div>;

  return (
    <div className="pb">
      <h1>{t('pbTitle')}</h1>
      <p className="admin-note">{t('pbIntro', { n: num(PICK) })}</p>
      {published && <p className="prapti-done">{t('pbPublished', { d: published })}</p>}

      <section className="pb-form">
        <label>
          {t('pbSubject')}
          <input value={draft.title} onChange={set('title')} placeholder={t('pbSubjectHint')} />
        </label>
        <label>
          {t('pbSubtitle')}
          <input value={draft.subtitle} onChange={set('subtitle')} />
        </label>
        <label>
          {t('pbSeries')}
          <input value={draft.series} onChange={set('series')} />
        </label>
        <div className="pb-dates">
          <label>
            {t('pbFrom')}
            <input type="date" value={draft.from} onChange={set('from')} />
          </label>
          <label>
            {t('pbTo')}
            <input type="date" value={draft.to} onChange={set('to')} />
          </label>
        </div>
        <label>
          {t('pbIntroField')}
          <textarea rows={4} value={draft.intro} onChange={set('intro')} />
        </label>
      </section>

      <h2 className="prapti-h">{t('pbPicked', { n: num(draft.picks.length), max: num(PICK) })}</h2>
      {!draft.picks.length && <p className="admin-note">{t('pbPickHint')}</p>}
      <ol className="pb-picked">
        {draft.picks.map((p, i) => (
          <li key={p.key}>
            <div className="pb-picked-head">
              <small>{p.source}</small>
              <span>
                <button type="button" className="chip" onClick={() => move(i, -1)} disabled={!i}>↑</button>
                <button type="button" className="chip" onClick={() => move(i, 1)} disabled={i === draft.picks.length - 1}>↓</button>
                <button type="button" className="chip" onClick={() => toggle(p)}>✕</button>
              </span>
            </div>
            <label>
              {t('pbPrasangTitle')}
              <input value={p.title} onChange={(e) => setPick(i, 'title', e.target.value)} />
            </label>
            <details>
              <summary>{t('pbReadText')}</summary>
              {p.text.split('\n').map((x, k) => <p key={k}>{x}</p>)}
            </details>
            <label>
              {t('pbLesson')}
              <input value={p.lesson} onChange={(e) => setPick(i, 'lesson', e.target.value)} />
            </label>
          </li>
        ))}
      </ol>

      <h2 className="prapti-h">{t('pbFind')}</h2>
      <div className="chips">
        <button type="button" className={!topic ? 'chip on' : 'chip'} onClick={() => setTopic('')}>{t('pbAllTopics')}</button>
        {topics.tagged.map((x) => (
          <button key={x.name} type="button" className={topic === x.name ? 'chip on' : 'chip tag'} onClick={() => setTopic(x.name)}>
            {x.name} ({num(x.n)})
          </button>
        ))}
      </div>
      {!topics.tagged.length && <p className="admin-note">{t('pbNoTags')}</p>}
      <details className="pb-more-topics">
        <summary>{t('pbSourceTopics')}</summary>
        <div className="chips">
          {topics.source.map((x) => (
            <button key={x.name} type="button" className={topic === x.name ? 'chip on' : 'chip'} onClick={() => setTopic(x.name)}>
              {x.name} ({num(x.n)})
            </button>
          ))}
        </div>
      </details>
      <div className="chips">
        <button type="button" className={!group ? 'chip on' : 'chip'} onClick={() => setGroup('')}>{t('pbAllSources')}</button>
        {GROUPS.map((g) => (
          <button key={g} type="button" className={group === g ? 'chip on' : 'chip'} onClick={() => setGroup(g)}>{t(`pbGroup_${g}`)}</button>
        ))}
      </div>
      <input className="search pv-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('pbSearch')} />
      <p className="admin-note">{t('pbResults', { n: num(results.length) })}</p>
      <ul className="pb-results">
        {results.slice(0, shown).map((p) => {
          const on = picked.has(p.key);
          return (
            <li key={p.key} className={on ? 'on' : ''}>
              <label className="pb-result-head">
                <input type="checkbox" checked={on} disabled={!on && draft.picks.length >= PICK} onChange={() => toggle(p)} />
                <span>
                  <strong>{p.title}</strong>
                  <small>{p.source}</small>
                </span>
              </label>
              <div className="chips">
                {p.tags.map((s) => <span key={s} className="chip tag on">{s}</span>)}
                {p.topics.filter((s) => !p.tags.includes(s)).map((s) => <span key={s} className="chip">{s}</span>)}
              </div>
              {open === p.key ? (
                <div className="pb-text">{p.text.split('\n').map((x, k) => <p key={k}>{x}</p>)}</div>
              ) : (
                <p className="pb-snippet">
                  {p.text.slice(0, 220)}…{' '}
                  <button type="button" className="link-btn" onClick={() => setOpen(p.key)}>{t('pbReadMore')}</button>
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {results.length > shown && (
        <button type="button" className="btn btn-ghost" onClick={() => setShown((n) => n + PAGE)}>{t('pbShowMore')}</button>
      )}

      <h2 className="prapti-h">{t('praptiVichar')}</h2>
      <label className="pb-form">
        {t('pbVicharHint')}
        <textarea rows={5} value={draft.vichar} onChange={set('vichar')} />
      </label>
      <label className="pb-form">
        {t('pbSource')}
        <input value={draft.source} onChange={set('source')} placeholder={autoSource} />
      </label>

      {problems.length > 0 && (
        <ul className="admin-error">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
      <div className="pb-actions">
        <button type="button" className="btn btn-primary" disabled={problems.length > 0 || status === 'saving'} onClick={publish}>
          {status === 'saving' ? t('tagSaving') : t('pbPublish')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => window.confirm(t('pbClearConfirm')) && setDraft(emptyDraft())}>{t('pbClear')}</button>
      </div>
      {status && status !== 'saving' && <p className="admin-error">{status}</p>}
    </div>
  );
}
