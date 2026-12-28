import { useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../i18n.js';
import { getAdminToken, setAdminToken, isAdminUnlocked, setAdminUnlocked, isPravachanUnlocked } from '../storage.js';
import AdminTabs from './AdminTabs.jsx';
import Custom from './Custom.jsx';
import Shastra from './Shastra.jsx';
import LiveHost from './LiveHost.jsx';
import Suggestions from './Suggestions.jsx';
import Prashna from './Prashna.jsx';
import PrasangAdmin from './PrasangAdmin.jsx';
import Builder from './Builder.jsx';
import { buildCustomQuizzes } from '../customQuizzes.js';

// Hidden admin page (#/enabledisablequizes, not linked anywhere): switch quizzes on/off
// for every visitor. The visibility list is public/data/quiz-config.json
// ({ disabled: [baseId…] }); saving commits that file to GitHub with a token kept
// only in this browser, and Vercel redeploys the site.
//
// The access code is only a gate for the page. It is checked in the browser
// against its SHA-256 hash, so the code itself is not in the site files; a second
// step emails a one-time code (api/otp.js). The unlock itself is still a flag in
// this browser, so the GitHub token is what actually protects the data.
export const CODE_HASH = '460d7b810b0ab8e55d8519736ed6d40e651a3392e0a0dc1cc798a332facdcc34';
const REPO = 'sanjay2621/vachanamrut-quiz';
const BRANCH = 'main';
const PATH = 'public/data/quiz-config.json';
const apiFor = (path) => `https://api.github.com/repos/${REPO}/contents/${path}`;

// One switch covers both languages: English quiz ids are the Gujarati ids with "en-"
export const baseId = (id) => id.replace(/^en-/, '');

// GitHub's contents API uses base64; go through UTF-8 bytes so Gujarati titles survive
const toB64 = (text) => {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
};
const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const ghHeaders = (token) => ({
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${token}`,
});

// Never leave the page stuck on "saving": give up after 30 s
const ghFetch = (url, opts = {}) => {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  return fetch(url, { ...opts, signal: ctl.signal })
    .catch((e) => {
      throw new Error(e.name === 'AbortError' ? 'timeout' : e.message);
    })
    .finally(() => clearTimeout(timer));
};

// Read/write a JSON file in the repo (default: the quiz config). Also used for video-tags.json.
export async function ghRead(token, path = PATH, empty = { disabled: [] }) {
  const r = await ghFetch(`${apiFor(path)}?ref=${BRANCH}`, { headers: ghHeaders(token), cache: 'no-store' });
  if (r.status === 404) return { sha: undefined, config: empty };
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const j = await r.json();
  let { content } = j;
  // Files over 1 MB come back without content; the blob API returns them
  if (j.encoding === 'none') {
    const b = await ghFetch(`https://api.github.com/repos/${REPO}/git/blobs/${j.sha}`, { headers: ghHeaders(token) });
    if (!b.ok) throw new Error(`GitHub ${b.status}`);
    ({ content } = await b.json());
  }
  return { sha: j.sha, config: JSON.parse(fromB64(content.replace(/\n/g, ''))) };
}

export async function ghWrite(token, config, sha, message, path = PATH) {
  const body = {
    message,
    content: toB64(`${JSON.stringify(config, null, 2)}\n`),
    branch: BRANCH,
    ...(sha ? { sha } : {}),
  };
  const r = await ghFetch(apiFor(path), { method: 'PUT', headers: ghHeaders(token), body: JSON.stringify(body) });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error(`GitHub ${r.status}${j.message ? `: ${j.message}` : ''}`);
  }
}

const KINDS = [
  { id: 'quiz', label: 'knowledgeQuiz' },
  { id: 'titles', label: 'titleQuiz' },
  { id: 'topics', label: 'topicQuiz' },
  { id: 'study', label: 'studyQuiz' },
  { id: 'subject', label: 'subjectQuizTab' },
  { id: 'custom', label: 'customQuizTab' },
  { id: 'ramayan', label: 'ramayanTab' },
  { id: 'mahabharat', label: 'mahabharatTab' },
  { id: 'prasang', label: 'prasangTab' },
  { id: 'granth', label: 'granthTab' },
];

// Two steps: the access code, then a one-time code emailed to the admin by the
// serverless function api/otp.js (see there). In `npm run dev` there is no /api, so
// the second step is skipped locally; the production build always needs it.
async function otpCall(body) {
  const r = await fetch('/api/otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || String(r.status)), { detail: j.detail });
  return j;
}

export function Gate({ onUnlock, title }) {
  const { t } = useLang();
  const [code, setCode] = useState('');
  const [otp, setOtp] = useState('');
  const [token, setToken] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const errText = (e) =>
    (({ code: t('adminWrongCode'), otp: t('otpWrong'), expired: t('otpExpired'), mail: t('otpMailFail'), 'not-configured': t('otpNotConfigured') })[e.message] ||
      t('otpFail', { e: e.message })) + (e.detail ? ` (${e.detail})` : '');

  const sendCode = async () => {
    setBusy(true);
    setError('');
    try {
      const j = await otpCall({ action: 'send', code });
      setToken(j.token);
      setOtp('');
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e) => {
    e.preventDefault();
    const h = await sha256(code);
    if (h !== CODE_HASH) return setError(t('adminWrongCode'));
    if (import.meta.env.DEV) {
      setAdminUnlocked(h);
      return onUnlock();
    }
    sendCode();
  };

  const submitOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await otpCall({ action: 'verify', token, otp });
      setAdminUnlocked(CODE_HASH);
      onUnlock();
    } catch (err) {
      setError(errText(err));
      setBusy(false);
    }
  };

  if (token)
    return (
      <form className="admin-gate" onSubmit={submitOtp}>
        <h1>{title || t('adminTitle')}</h1>
        <p className="admin-note">{t('otpSent')}</p>
        <label htmlFor="admin-otp">{t('otpLabel')}</label>
        <input
          id="admin-otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          value={otp}
          onChange={(e) => {
            setOtp(e.target.value.replace(/\D/g, ''));
            setError('');
          }}
        />
        {error && <p className="admin-error">{error}</p>}
        <button className="btn btn-primary" type="submit" disabled={otp.length !== 6 || busy}>{t('otpLogin')}</button>
        <button className="btn btn-ghost" type="button" onClick={sendCode} disabled={busy}>{t('otpResend')}</button>
      </form>
    );

  return (
    <form className="admin-gate" onSubmit={submitCode}>
      <h1>{title || t('adminTitle')}</h1>
      <label htmlFor="admin-code">{t('adminCode')}</label>
      <input
        id="admin-code"
        type="password"
        autoComplete="off"
        autoFocus
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
          setError('');
        }}
      />
      {error && <p className="admin-error">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={!code || busy}>{busy ? t('otpSending') : t('adminUnlock')}</button>
    </form>
  );
}

// Tabs: #/enabledisablequizes (on/off lists) and #/enabledisablequizes/create (builder);
// the pravachan library is a third tab that links to its own page.
export default function Admin({ data, config, onSaved, tab }) {
  const { t, num, lang } = useLang();
  const [unlocked, setUnlocked] = useState(() => isAdminUnlocked(CODE_HASH));
  const [token, setToken] = useState(() => getAdminToken());
  const [tokenInput, setTokenInput] = useState('');
  const [saved, setSaved] = useState(() => new Set(config.disabled || []));
  const [disabled, setDisabled] = useState(() => new Set(config.disabled || []));
  // Custom quizzes made with the builder below (saved in the same config file)
  const [savedCustom, setSavedCustom] = useState(() => config.custom || []);
  const [customs, setCustoms] = useState(() => config.custom || []);
  const [status, setStatus] = useState(null); // { kind: 'ok' | 'err' | 'busy', msg }
  // True while there are changes not yet written to GitHub; a later load from
  // GitHub (e.g. right after pasting the token) must not throw them away
  const dirty = useRef(false);

  // With a token, start from the file on GitHub: the deployed copy can lag a
  // minute behind a save while Vercel rebuilds.
  useEffect(() => {
    if (!unlocked || !token) return;
    let cancelled = false;
    ghRead(token)
      .then(({ config: c }) => {
        if (cancelled) return;
        const remoteCustom = c.custom || [];
        setSaved(new Set(c.disabled || []));
        setSavedCustom(remoteCustom);
        if (!dirty.current) {
          setDisabled(new Set(c.disabled || []));
          setCustoms(remoteCustom);
          return;
        }
        // Keep unsaved local work: add local special quizzes GitHub doesn't have yet
        const remoteIds = new Set(remoteCustom.map((x) => x.id));
        setCustoms((prev) => [...remoteCustom, ...prev.filter((x) => !remoteIds.has(x.id))]);
      })
      .catch((e) => !cancelled && setStatus({ kind: 'err', msg: t('adminLoadFail', { e: e.message }) }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, token]);

  const quizzes = useMemo(() => [...data.quizzes, ...buildCustomQuizzes(data.quizzes, customs, lang)], [data, customs, lang]);
  const groups = useMemo(() => {
    const secName = Object.fromEntries([...data.sections, ...(data.epics?.prasang?.parts || []), ...(data.epics?.granth?.parts || []), ...(data.epics?.ramayan?.parts || []), ...(data.epics?.mahabharat?.parts || [])].map((s) => [s.id, s.name]));
    const subjName = Object.fromEntries((data.subjects || []).map((s) => [s.id, s.name]));
    return KINDS.map((k) => {
      const qs = quizzes.filter((q) => (q.kind || 'quiz') === k.id);
      const byGroup = new Map();
      for (const q of qs) {
        const g = k.id === 'custom' ? 'custom' : (k.id === 'subject' ? q.subject : q.section) || 'mix';
        if (!byGroup.has(g)) byGroup.set(g, []);
        byGroup.get(g).push(q);
      }
      const subs = [...byGroup].map(([g, list]) => ({
        id: g,
        name: g === 'custom' ? t('customQuizTab') : (k.id === 'subject' ? subjName[g] : secName[g]) || t('mixLabel'),
        quizzes: list,
      }));
      return { ...k, quizzes: qs, subs };
    }).filter((k) => k.quizzes.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, quizzes]);

  // A direct link to the builder before its tab is switched on goes back to the admin page
  const builderLocked = tab === 'builder' && !isPravachanUnlocked('builder');
  useEffect(() => {
    if (builderLocked) window.location.replace('#/enabledisablequizes');
  }, [builderLocked]);
  if (!unlocked) return <Gate onUnlock={() => setUnlocked(true)} />;
  if (builderLocked) return null;

  const all = quizzes;
  const isOn = (q) => !disabled.has(baseId(q.id));
  const onCount = (list) => list.filter(isOn).length;
  const setMany = (list, on) => {
    dirty.current = true;
    return setDisabled((prev) => {
      const next = new Set(prev);
      for (const q of list) on ? next.delete(baseId(q.id)) : next.add(baseId(q.id));
      return next;
    });
  };
  const customIds = new Set(customs.map((c) => c.id));
  const savedCustomIds = new Set(savedCustom.map((c) => c.id));
  const changed =
    [...disabled].filter((id) => !saved.has(id)).length +
    [...saved].filter((id) => !disabled.has(id)).length +
    [...customIds].filter((id) => !savedCustomIds.has(id)).length +
    [...savedCustomIds].filter((id) => !customIds.has(id)).length;

  // The builder saves straight away: the new quiz is either switched on or left off
  const createCustom = async (c, enable) => {
    dirty.current = true;
    const nextCustoms = [...customs, c];
    const nextDisabled = new Set(disabled);
    if (enable) nextDisabled.delete(c.id);
    else nextDisabled.add(c.id);
    setCustoms(nextCustoms);
    setDisabled(nextDisabled);
    const ok = await save(nextCustoms, nextDisabled, enable ? t('customSavedOn') : t('customSavedOff'));
    if (!ok) {
      // Undo, so retrying from the (kept) form doesn't add the quiz twice
      setCustoms(customs);
      setDisabled(disabled);
    }
    return ok;
  };
  const deleteCustom = (id) => {
    if (!window.confirm(t('customDeleteConfirm'))) return;
    dirty.current = true;
    setCustoms((prev) => prev.filter((c) => c.id !== id));
    setDisabled((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  // Returns true when the file was written
  const save = async (nextCustoms = customs, nextDisabled = disabled, okMsg = t('adminSaved')) => {
    if (!token) {
      setStatus({ kind: 'err', msg: t('adminNeedToken') });
      return false;
    }
    setStatus({ kind: 'busy', msg: t('adminSaving') });
    const ids = new Set(nextCustoms.map((c) => c.id));
    // Drop switches for custom quizzes that no longer exist
    const next = {
      disabled: [...nextDisabled].filter((id) => !id.startsWith('custom-') || ids.has(id)).sort(),
      custom: nextCustoms,
    };
    try {
      const { sha } = await ghRead(token);
      await ghWrite(token, next, sha, `Quiz visibility: ${next.disabled.length} hidden, ${nextCustoms.length} special (admin page)`);
      setSaved(new Set(next.disabled));
      setSavedCustom(nextCustoms);
      dirty.current = false;
      onSaved(next);
      setStatus({ kind: 'ok', msg: okMsg });
      return true;
    } catch (e) {
      setStatus({ kind: 'err', msg: t('adminSaveFail', { e: e.message }) });
      return false;
    }
  };

  const OnOff = ({ list }) => (
    <span className="admin-bulk">
      <button type="button" className="chip" onClick={() => setMany(list, true)}>{t('adminAllOn')}</button>
      <button type="button" className="chip" onClick={() => setMany(list, false)}>{t('adminAllOff')}</button>
    </span>
  );

  return (
    <div className="admin">
      <AdminTabs active={tab || ''} />
      <h1>{tab === 'shastra' ? t('shastraTitle') : tab === 'builder' ? t('adminTabBuilder') : tab === 'create' ? t('customTitle') : tab === 'host' ? t('liveTitle') : tab === 'suggestions' ? t('sugTitle') : tab === 'prashna' ? t('prashnaTitle') : tab === 'add-prasang' ? t('prasangAdminTitle') : t('adminTitle')}</h1>
      <p className="admin-note">{tab === 'shastra' ? t('shastraIntro') : tab === 'builder' ? t('builderIntro') : tab === 'create' ? t('customIntro') : tab === 'host' ? t('liveIntro') : tab === 'prashna' ? t('prashnaIntro') : tab === 'add-prasang' ? t('prasangIntro') : t('adminIntro')}</p>

      {tab !== 'prashna' && tab !== 'shastra' && (
      <section className="admin-token">
        {token ? (
          <p>
            {t('adminTokenSet')}{' '}
            <button type="button" className="chip" onClick={() => { setAdminToken(''); setToken(''); }}>
              {t('adminTokenRemove')}
            </button>
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = tokenInput.trim();
              setAdminToken(v);
              setToken(v);
              setTokenInput('');
            }}
          >
            <label htmlFor="admin-token">{t('adminToken')}</label>
            <p className="admin-note">{t('adminTokenHelp', { repo: REPO })}</p>
            <input
              id="admin-token"
              type="password"
              autoComplete="off"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
            />
            <button className="btn btn-ghost" type="submit" disabled={!tokenInput.trim()}>{t('adminTokenSave')}</button>
          </form>
        )}
      </section>
      )}

      {tab === 'shastra' ? (
        <Shastra />
      ) : tab === 'builder' ? (
        <Builder token={token} />
      ) : tab === 'prashna' ? (
        <Prashna data={data} />
      ) : tab === 'add-prasang' ? (
        <PrasangAdmin token={token} />
      ) :tab === 'suggestions' ? (
        <Suggestions />
      ) : tab === 'host' ? (
        <LiveHost quizzes={quizzes} />
      ) : tab === 'create' ? (
        <>
          {status && <p className={`admin-status ${status.kind}`}>{status.msg}</p>}
          <Custom data={data} onCreate={createCustom} busy={status?.kind === 'busy'} />
        </>
      ) : (
      <>
      <div className="admin-summary">
        <strong>{t('adminVisible', { a: num(onCount(all)), b: num(all.length) })}</strong>
        <OnOff list={all} />
      </div>

      {groups.map((k) => (
        <details key={k.id} className="admin-kind" open={k.id === 'custom'}>
          <summary>
            {t(k.label)} <span className="chip-count">{num(onCount(k.quizzes))} / {num(k.quizzes.length)}</span>
          </summary>
          <div className="admin-kind-bulk"><OnOff list={k.quizzes} /></div>
          {k.subs.map((s) => (
            <div key={s.id} className="admin-group">
              <div className="admin-group-head">
                <strong>{s.name}</strong>
                <span className="chip-count">{num(onCount(s.quizzes))} / {num(s.quizzes.length)}</span>
                <OnOff list={s.quizzes} />
              </div>
              {s.quizzes.map((q) => (
                <label key={q.id} className={isOn(q) ? 'admin-row' : 'admin-row off'}>
                  <input type="checkbox" checked={isOn(q)} onChange={(e) => setMany([q], e.target.checked)} />
                  <span>{q.title}</span>
                  <small>{t('adminQs', { n: num(q.questions.length) })}</small>
                  {q.kind === 'custom' && (
                    <>
                      <a className="chip" href={`#/quiz/${q.id}`}>{t('customPreview')}</a>
                      <button type="button" className="chip" onClick={(e) => { e.preventDefault(); deleteCustom(baseId(q.id)); }}>{t('customDelete')}</button>
                    </>
                  )}
                </label>
              ))}
            </div>
          ))}
        </details>
      ))}

      <div className="admin-savebar">
        <span>{changed ? t('adminUnsaved', { n: num(changed) }) : t('adminNoChanges')}</span>
        {status && <span className={`admin-status ${status.kind}`}>{status.msg}</span>}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => save()}
          disabled={!changed || status?.kind === 'busy'}
        >
          {t('adminSave')}
        </button>
      </div>
      </>
      )}
    </div>
  );
}
