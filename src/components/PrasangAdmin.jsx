import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';
import { getGeminiKey, setGeminiKey } from '../storage.js';
import { readPhoto } from '../ocr.js';
import { ghRead, ghWrite } from './Admin.jsx';

// Admin tab #/enabledisablequizes/add-prasang: photo(s) of a printed prasang + its subject.
// The text is read from the photo, checked against it here, and only the text is
// published to public/data/prasang.json ({ prasangs: [{ id, subject, text, added }] }).
const PATH = 'public/data/prasang.json';
const EMPTY = { prasangs: [] };

export default function PrasangAdmin({ token }) {
  const { t, num } = useLang();
  const [key, setKey] = useState(() => getGeminiKey());
  const [keyInput, setKeyInput] = useState('');
  const [files, setFiles] = useState([]);
  const [urls, setUrls] = useState([]);
  const [subject, setSubject] = useState('');
  const [text, setText] = useState(null); // null until a photo is read or an entry is edited
  const [editing, setEditing] = useState(null);
  const [list, setList] = useState([]);
  const [status, setStatus] = useState(null);
  const [fileKey, setFileKey] = useState(0); // remounts the file input to clear it
  const busy = status?.kind === 'busy';

  useEffect(() => {
    const next = files.map((f) => URL.createObjectURL(f));
    setUrls(next);
    return () => next.forEach(URL.revokeObjectURL);
  }, [files]);

  useEffect(() => {
    let cancelled = false;
    const load = token
      ? ghRead(token, PATH, EMPTY).then((r) => r.config)
      : fetch('/data/prasang.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : EMPTY));
    load
      .then((d) => !cancelled && setList(d.prasangs || []))
      .catch((e) => !cancelled && setStatus({ kind: 'err', msg: t('adminLoadFail', { e: e.message }) }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const subjects = [...new Set(list.map((p) => p.subject))].sort((a, b) => a.localeCompare(b, 'gu'));

  const reset = () => {
    setFiles([]);
    setSubject('');
    setText(null);
    setEditing(null);
    setFileKey((k) => k + 1);
  };

  const read = async (e) => {
    e.preventDefault();
    try {
      const pages = [];
      for (let i = 0; i < files.length; i++) {
        setStatus({ kind: 'busy', msg: t('prasangReading', { a: num(i + 1), b: num(files.length) }) });
        pages.push(await readPhoto(files[i], key));
      }
      setText(pages.join('\n\n'));
      setStatus({ kind: 'ok', msg: t('prasangCheck') });
    } catch (err) {
      setStatus({ kind: 'err', msg: t('prasangReadFail', { e: err.message }) });
    }
  };

  // Always applies the change to the latest file on GitHub, not to the copy on screen
  const commit = async (change, message, okMsg) => {
    if (!token) {
      setStatus({ kind: 'err', msg: t('adminNeedToken') });
      return false;
    }
    setStatus({ kind: 'busy', msg: t('adminSaving') });
    try {
      const { sha, config } = await ghRead(token, PATH, EMPTY);
      const next = { prasangs: change(config.prasangs || []) };
      await ghWrite(token, next, sha, message, PATH);
      setList(next.prasangs);
      setStatus({ kind: 'ok', msg: okMsg });
      return true;
    } catch (err) {
      setStatus({ kind: 'err', msg: t('adminSaveFail', { e: err.message }) });
      return false;
    }
  };

  const publish = async () => {
    const entry = { subject: subject.trim().replace(/\s+/g, ' '), text: text.trim() };
    const ok = await commit(
      (prev) =>
        editing
          ? prev.map((p) => (p.id === editing ? { ...p, ...entry } : p))
          : [...prev, { id: `p-${Date.now().toString(36)}`, ...entry, added: new Date().toISOString().slice(0, 10) }],
      `Prasang: ${editing ? 'edit' : 'add'} (${entry.subject})`,
      t('prasangSaved')
    );
    if (ok) reset();
  };

  const edit = (p) => {
    setFiles([]);
    setFileKey((k) => k + 1);
    setEditing(p.id);
    setSubject(p.subject);
    setText(p.text);
    setStatus(null);
    window.scrollTo({ top: 0 });
  };

  const remove = async (p) => {
    if (!window.confirm(t('prasangDeleteConfirm'))) return;
    const ok = await commit((prev) => prev.filter((x) => x.id !== p.id), `Prasang: delete (${p.subject})`, t('prasangDeleted'));
    if (ok && editing === p.id) reset();
  };

  return (
    <div className="prasang-admin">
      <section className="admin-token">
        {key ? (
          <p>
            {t('prasangKeySet')}{' '}
            <button type="button" className="chip" onClick={() => { setGeminiKey(''); setKey(''); }}>
              {t('adminTokenRemove')}
            </button>
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = keyInput.trim();
              setGeminiKey(v);
              setKey(v);
              setKeyInput('');
            }}
          >
            <label htmlFor="gemini-key">{t('prasangKey')}</label>
            <p className="admin-note">
              {t('prasangKeyHelp')}{' '}
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>
            </p>
            <input id="gemini-key" type="password" autoComplete="off" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
            <button className="btn btn-ghost" type="submit" disabled={!keyInput.trim()}>{t('adminTokenSave')}</button>
          </form>
        )}
      </section>

      <form className="prasang-form" onSubmit={read}>
        <label className="custom-field">
          {t('prasangImage')}
          <input key={fileKey} type="file" accept="image/*" multiple onChange={(e) => setFiles([...e.target.files])} />
        </label>
        <label className="custom-field">
          {t('prasangSubject')}
          <input type="text" list="prasang-subjects" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <datalist id="prasang-subjects">
            {subjects.map((s) => <option key={s} value={s} />)}
          </datalist>
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy || !key || !files.length || !subject.trim()}>
          {t('prasangSubmit')}
        </button>
      </form>

      {status && <p className={`admin-status ${status.kind}`}>{status.msg}</p>}

      {text !== null && (
        <section className="prasang-review">
          <div className={urls.length ? 'prasang-compare' : ''}>
            {urls.length > 0 && (
              <div className="prasang-photos">
                {urls.map((u) => <img key={u} src={u} alt="" />)}
              </div>
            )}
            <textarea lang="gu" spellCheck="false" value={text} onChange={(e) => setText(e.target.value)} aria-label={t('prasangText')} />
          </div>
          <div className="custom-create">
            <button type="button" className="btn btn-ghost" onClick={() => { reset(); setStatus(null); }}>{t('prasangCancel')}</button>
            <button type="button" className="btn btn-primary" onClick={publish} disabled={busy || !text.trim() || !subject.trim()}>
              {t(editing ? 'prasangUpdate' : 'prasangPublish')}
            </button>
          </div>
        </section>
      )}

      {list.length > 0 && (
        <section className="admin-token">
          {[...list].reverse().map((p) => (
            <div key={p.id} className="admin-row">
              <span><strong>{p.subject}</strong> · {p.text.slice(0, 60)}…</span>
              <button type="button" className="chip" disabled={busy} onClick={() => edit(p)}>{t('prasangEdit')}</button>
              <button type="button" className="chip" disabled={busy} onClick={() => remove(p)}>{t('customDelete')}</button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
