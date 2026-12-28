import { useMemo, useState } from 'react';
import { useLang } from '../i18n.js';
import { norm, searchTerms, matchesAll } from '../textSearch.jsx';
import { customPool, pickQuestions, granthKey, EPIC_KINDS } from '../customQuizzes.js';

// Custom quiz builder, shown inside the admin page: pick any Vachanamrut (all
// questions, hidden quizzes included), question kinds and a size, generate a fixed
// set of questions, preview it and add it as a quiz. The admin page then saves it to
// quiz-config.json (`custom`), switched off until it is enabled there.
export const KINDS = [
  { id: 'quiz', label: 'knowledgeQuiz' },
  { id: 'titles', label: 'titleQuiz' },
  { id: 'topics', label: 'topicQuiz' },
  { id: 'study', label: 'studyQuiz' },
  { id: 'subject', label: 'subjectQuizTab' },
];
const SIZES = [10, 20, 25, 30, 50, 'all'];

export default function Custom({ data, onCreate, busy }) {
  const { t, num } = useLang();
  const [picked, setPicked] = useState(() => new Set());
  const [kinds, setKinds] = useState(KINDS.map((k) => k.id));
  const [count, setCount] = useState(25);
  const [query, setQuery] = useState('');
  const [section, setSection] = useState('all');
  const [title, setTitle] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [draft, setDraft] = useState(null); // generated questions awaiting "add"
  const [pPicked, setPPicked] = useState(() => new Set()); // Adhiveshan prasang numbers
  const [pQuery, setPQuery] = useState('');
  const [gPicked, setGPicked] = useState(() => new Set()); // granth shloks/passages, keys "sp:45"
  const [ePicked, setEPicked] = useState(() => new Set()); // Ramayan/Mahabharat parts, keys "ramayan:bal"

  const vByNo = useMemo(() => new Map(data.vachanamruts.map((v) => [v.vachno, v])), [data]);
  const order = useMemo(() => new Map(data.vachanamruts.map((v, i) => [v.vachno, i])), [data]);
  const terms = searchTerms(query);
  const list = data.vachanamruts.filter(
    (v) => (section === 'all' || v.section === section) && (!terms.length || matchesAll(norm(`${v.ref} ${v.title}`), terms))
  );
  const nos = [...picked].sort((a, b) => order.get(a) - order.get(b));
  const prasangs = [...pPicked].sort((a, b) => a - b);
  const granth = [...gPicked];
  const epicParts = [...ePicked];
  const pool = customPool(data.quizzes, nos, kinds, prasangs, granth, epicParts);
  const total = nos.length + prasangs.length + granth.length + epicParts.length;

  // Ramayan / Mahabharat: one row per kanda/parva, with its question count
  const epicGroups = useMemo(
    () =>
      EPIC_KINDS.map((kind) => {
        const epic = data.epics?.[kind];
        if (!epic) return null;
        const count = {};
        for (const q of data.quizzes) if (q.kind === kind) count[q.section] = (count[q.section] || 0) + q.questions.length;
        const items = epic.parts.filter((p) => count[p.id]).map((p) => ({ key: `${kind}:${p.id}`, name: p.name, count: count[p.id] }));
        return items.length ? { id: kind, name: epic.name, items } : null;
      }).filter(Boolean),
    [data]
  );
  const toggleEpic = (items, on) =>
    change(() =>
      setEPicked((prev) => {
        const next = new Set(prev);
        for (const p of items) on ? next.add(p.key) : next.delete(p.key);
        return next;
      })
    );

  // Yogi Gita / Shikshapatri / Satsang Diksha: every shloka (passage) found in the granth quizzes,
  // grouped by book
  const granthGroups = useMemo(() => {
    const parts = data.epics?.granth?.parts || [];
    const byKey = new Map();
    for (const q of data.quizzes) {
      if (q.kind !== 'granth') continue;
      for (const x of q.questions) {
        const key = granthKey(x.id);
        if (!key) continue;
        const p = byKey.get(key) || { key, no: Number(key.split(':')[1]), label: x.ref, section: q.section, count: 0 };
        p.count++;
        byKey.set(key, p);
      }
    }
    return parts
      .map((part) => ({ ...part, items: [...byKey.values()].filter((p) => p.section === part.id).sort((a, b) => a.no - b.no) }))
      .filter((g) => g.items.length);
  }, [data]);
  const toggleGranth = (items, on) =>
    change(() =>
      setGPicked((prev) => {
        const next = new Set(prev);
        for (const p of items) on ? next.add(p.key) : next.delete(p.key);
        return next;
      })
    );

  // Adhiveshan prasangs found in the prasang quizzes, grouped by category
  const prasangGroups = useMemo(() => {
    const parts = data.epics?.prasang?.parts || [];
    const byN = new Map();
    for (const q of data.quizzes) {
      if (q.kind !== 'prasang') continue;
      for (const x of q.questions) {
        const p = byN.get(x.n) || { n: x.n, title: x.title, section: q.section, count: 0 };
        p.count++;
        byN.set(x.n, p);
      }
    }
    return parts
      .map((part) => ({ ...part, items: [...byN.values()].filter((p) => p.section === part.id).sort((a, b) => a.n - b.n) }))
      .filter((g) => g.items.length);
  }, [data]);
  const pTerms = searchTerms(pQuery);
  const shownGroups = prasangGroups
    .map((g) => ({ ...g, items: g.items.filter((p) => !pTerms.length || matchesAll(norm(`${p.n} ${p.title}`), pTerms)) }))
    .filter((g) => g.items.length);
  const togglePrasang = (items, on) =>
    change(() =>
      setPPicked((prev) => {
        const next = new Set(prev);
        for (const p of items) on ? next.add(p.n) : next.delete(p.n);
        return next;
      })
    );

  const change = (fn) => {
    fn();
    setDraft(null);
  };
  const toggle = (no) =>
    change(() =>
      setPicked((prev) => {
        const next = new Set(prev);
        next.has(no) ? next.delete(no) : next.add(no);
        return next;
      })
    );
  const setAll = (vs, on) =>
    change(() =>
      setPicked((prev) => {
        const next = new Set(prev);
        for (const v of vs) on ? next.add(v.vachno) : next.delete(v.vachno);
        return next;
      })
    );
  const toggleKind = (k) => change(() => setKinds((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k])));
  const allListed = list.length > 0 && list.every((v) => picked.has(v.vachno));
  const autoTitle = () => {
    const refs = [
      ...nos.map((no) => vByNo.get(no)?.ref),
      ...prasangs.map((n) => `${t('prasangTab')} ${n}`),
      ...granthGroups.filter((g) => g.items.some((p) => gPicked.has(p.key))).map((g) => g.name),
      ...epicGroups.flatMap((g) => g.items.filter((p) => ePicked.has(p.key)).map((p) => p.name)),
    ];
    return `${t('customQuizTab')} — ${refs.slice(0, 3).join(', ')}${refs.length > 3 ? ' …' : ''}`;
  };

  // Saves to GitHub right away (switched on or off); the form resets only on success
  const add = async (enable) => {
    const ok = await onCreate({
      id: `custom-${Date.now().toString(36)}`,
      title: title.trim() || autoTitle(),
      ...(titleEn.trim() ? { titleEn: titleEn.trim() } : {}),
      nos,
      ...(prasangs.length ? { prasangs } : {}),
      ...(granth.length ? { granth } : {}),
      ...(epicParts.length ? { epics: epicParts } : {}),
      questions: draft.map((q) => q.id),
      created: new Date().toISOString().slice(0, 10),
    }, enable);
    if (!ok) return;
    setPicked(new Set());
    setPPicked(new Set());
    setGPicked(new Set());
    setEPicked(new Set());
    setTitle('');
    setTitleEn('');
    setDraft(null);
  };

  return (
    <section className="custom admin-builder">
      <h2>{t('customTitle')}</h2>
      <p className="admin-note">{t('customIntro')}</p>

      <div className="custom-picked">
        <div className="custom-picked-head">
          <strong>{t('customPicked', { n: num(nos.length) })}{prasangs.length > 0 && ` · ${t('customPrasangPicked', { n: num(prasangs.length) })}`}{granth.length > 0 && ` · ${t('customGranthPicked', { n: num(granth.length) })}`}{epicParts.length > 0 && ` · ${t('customEpicPicked', { n: num(epicParts.length) })}`}</strong>
          {total > 0 && <button type="button" className="chip" onClick={() => change(() => { setPicked(new Set()); setPPicked(new Set()); setGPicked(new Set()); setEPicked(new Set()); })}>{t('customClear')}</button>}
        </div>
        {total > 0 ? (
          <div className="custom-tags">
            {prasangs.map((n) => (
              <button key={`p${n}`} type="button" className="chip on" onClick={() => togglePrasang([{ n }], false)}>
                {t('prasangTab')} {num(n)} ✕
              </button>
            ))}
            {granthGroups.map((g) => {
              const n = g.items.filter((p) => gPicked.has(p.key)).length;
              return n ? (
                <button key={g.id} type="button" className="chip on" onClick={() => toggleGranth(g.items, false)}>
                  {g.name}: {num(n)} ✕
                </button>
              ) : null;
            })}
            {epicGroups.flatMap((g) =>
              g.items.filter((p) => ePicked.has(p.key)).map((p) => (
                <button key={p.key} type="button" className="chip on" onClick={() => toggleEpic([p], false)}>
                  {p.name} ✕
                </button>
              ))
            )}
            {nos.map((no) => (
              <button key={no} type="button" className="chip on" onClick={() => toggle(no)} title={vByNo.get(no)?.title}>
                {vByNo.get(no)?.ref} ✕
              </button>
            ))}
          </div>
        ) : (
          <p className="admin-note">{t('customNone')}</p>
        )}
      </div>

      <div className="custom-options">
        <div>
          <strong>{t('customTypes')}</strong>
          <div className="chips">
            {KINDS.map((k) => (
              <button key={k.id} type="button" className={kinds.includes(k.id) ? 'chip on' : 'chip'} onClick={() => toggleKind(k.id)}>{t(k.label)}</button>
            ))}
          </div>
        </div>
        <div>
          <strong>{t('customSize')}</strong>
          <div className="chips">
            {SIZES.map((s) => (
              <button key={s} type="button" className={count === s ? 'chip on' : 'chip'} onClick={() => change(() => setCount(s))}>
                {s === 'all' ? t('all') : num(s)}
              </button>
            ))}
          </div>
        </div>
        <label className="custom-field">
          <strong>{t('customName')}</strong>
          <input value={title} placeholder={total ? autoTitle() : ''} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="custom-field">
          <strong>{t('customNameEn')}</strong>
          <input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
        </label>
        <div className="custom-create">
          <span className="admin-note">{total ? t('customAvailable', { n: num(pool.length) }) : ''}</span>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!pool.length}
            onClick={() => setDraft(pickQuestions(pool, count))}
          >
            {draft ? t('customRegenerate') : t('customGenerate')}
          </button>
          {draft && (
            <>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => add(false)}>{t('customSaveOff')}</button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => add(true)}>{t('customSaveOn', { n: num(draft.length) })}</button>
            </>
          )}
        </div>
      </div>

      {draft && (
        <ol className="custom-preview">
          {draft.map((q) => (
            <li key={q.id}>
              <small>{q.ref}</small> {q.question} <em>→ {q.options[q.answer]}</em>
            </li>
          ))}
        </ol>
      )}

      <input className="search pv-search" type="search" placeholder={t('customSearch')} value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="chips" role="tablist" aria-label={t('pickSection')}>
        <button type="button" className={section === 'all' ? 'chip on' : 'chip'} onClick={() => setSection('all')}>{t('all')}</button>
        {data.sections.map((s) => (
          <button type="button" key={s.id} className={section === s.id ? 'chip on' : 'chip'} onClick={() => setSection(s.id)}>{s.name}</button>
        ))}
      </div>
      {list.length > 0 && (
        <button type="button" className="chip custom-all" onClick={() => setAll(list, !allListed)}>
          {allListed ? t('customUnselectShown') : t('customSelectShown', { n: num(list.length) })}
        </button>
      )}
      <div className="custom-list">
        {list.map((v) => (
          <label key={v.vachno} className={picked.has(v.vachno) ? 'admin-row on' : 'admin-row'}>
            <input type="checkbox" checked={picked.has(v.vachno)} onChange={() => toggle(v.vachno)} />
            <strong className="custom-ref">{v.ref}</strong>
            <span>{v.title}</span>
          </label>
        ))}
        {!list.length && <p className="admin-note">{t('pravachanNoResults')}</p>}
      </div>

      {prasangGroups.length > 0 && (
        <div className="custom-prasang">
          <h3>{t('customPrasangTitle')}</h3>
          <p className="admin-note">{t('customPrasangHint')}</p>
          <input className="search pv-search" type="search" placeholder={t('customPrasangSearch')} value={pQuery} onChange={(e) => setPQuery(e.target.value)} />
          {shownGroups.map((g) => {
            const allOn = g.items.every((p) => pPicked.has(p.n));
            return (
              <div key={g.id} className="custom-list">
                <button type="button" className="chip custom-all" onClick={() => togglePrasang(g.items, !allOn)}>
                  {g.name} — {allOn ? t('customUnselectShown') : t('customSelectShown', { n: num(g.items.length) })}
                </button>
                {g.items.map((p) => (
                  <label key={p.n} className={pPicked.has(p.n) ? 'admin-row on' : 'admin-row'}>
                    <input type="checkbox" checked={pPicked.has(p.n)} onChange={() => togglePrasang([p], !pPicked.has(p.n))} />
                    <strong className="custom-ref">{num(p.n)}</strong>
                    <span>{p.title} <small>({num(p.count)})</small></span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
      )}
      {granthGroups.length > 0 && (
        <div className="custom-prasang">
          <h3>{t('customGranthTitle')}</h3>
          <p className="admin-note">{t('customGranthHint')}</p>
          {granthGroups.map((g) => {
            const allOn = g.items.every((p) => gPicked.has(p.key));
            const n = g.items.filter((p) => gPicked.has(p.key)).length;
            return (
              <details key={g.id} className="custom-list">
                <summary>
                  <strong>{g.name}</strong> <small>({num(n)} / {num(g.items.length)})</small>{' '}
                  <button type="button" className="chip custom-all" onClick={(e) => { e.preventDefault(); toggleGranth(g.items, !allOn); }}>
                    {allOn ? t('customUnselectShown') : t('customSelectShown', { n: num(g.items.length) })}
                  </button>
                </summary>
                {g.items.map((p) => (
                  <label key={p.key} className={gPicked.has(p.key) ? 'admin-row on' : 'admin-row'}>
                    <input type="checkbox" checked={gPicked.has(p.key)} onChange={() => toggleGranth([p], !gPicked.has(p.key))} />
                    <strong className="custom-ref">{p.label.includes('—') ? `${t('customGranthPart', { n: num(p.no) })}` : num(p.no)}</strong>
                    <span>{p.label.includes('—') ? p.label : p.label} <small>({num(p.count)})</small></span>
                  </label>
                ))}
              </details>
            );
          })}
        </div>
      )}
      {epicGroups.length > 0 && (
        <div className="custom-prasang">
          <h3>{t('customEpicTitle')}</h3>
          <p className="admin-note">{t('customEpicHint')}</p>
          {epicGroups.map((g) => {
            const allOn = g.items.every((p) => ePicked.has(p.key));
            return (
              <div key={g.id} className="custom-list">
                <button type="button" className="chip custom-all" onClick={() => toggleEpic(g.items, !allOn)}>
                  {g.name} — {allOn ? t('customUnselectShown') : t('customSelectShown', { n: num(g.items.length) })}
                </button>
                {g.items.map((p) => (
                  <label key={p.key} className={ePicked.has(p.key) ? 'admin-row on' : 'admin-row'}>
                    <input type="checkbox" checked={ePicked.has(p.key)} onChange={() => toggleEpic([p], !ePicked.has(p.key))} />
                    <span>{p.name} <small>({num(p.count)})</small></span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
