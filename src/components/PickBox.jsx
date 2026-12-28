import { useEffect, useId, useState } from 'react';
import { useLang } from '../i18n.js';
import { isAdminUnlocked, isPravachanUnlocked } from '../storage.js';
import { getPicks, setPicks, usePicks } from '../picks.js';
import { useTags, saveTags, tagKey, allSubjects } from '../prasangTags.js';
import { CODE_HASH } from './Admin.jsx';

// Shown with every prasang: its subjects (everyone), the subject editor (unlocked admin)
// and the "use in a pravachan" tick box (admin with the builder tab on)
export default function PickBox({ pick }) {
  return (
    <>
      <TagBox pickKey={pick.key} />
      <TickBox pick={pick} />
    </>
  );
}

function TickBox({ pick }) {
  const { t } = useLang();
  const picks = usePicks();
  if (!isAdminUnlocked(CODE_HASH) || !isPravachanUnlocked('builder')) return null;
  const on = picks.some((p) => p.key === pick.key);
  const toggle = () => setPicks(on ? getPicks().filter((p) => p.key !== pick.key) : [...getPicks(), pick]);
  return (
    <label className={on ? 'pickbox on' : 'pickbox'} data-hl-skip>
      <input type="checkbox" checked={on} onChange={toggle} />
      {t('pickPrasang')}
    </label>
  );
}

function TagBox({ pickKey }) {
  const { t } = useLang();
  const tags = useTags();
  const admin = isAdminUnlocked(CODE_HASH);
  const saved = tags?.[tagKey(pickKey)] || [];
  const [draft, setDraft] = useState(null); // null = not editing
  const [input, setInput] = useState('');
  const [status, setStatus] = useState('');
  const listId = useId();
  useEffect(() => setDraft(null), [pickKey]);

  if (!tags) return null;
  if (!admin) {
    if (!saved.length) return null;
    return (
      <div className="chips tagbox" data-hl-skip>
        {saved.map((s) => <span key={s} className="chip tag">{s}</span>)}
      </div>
    );
  }

  const list = draft || saved;
  const changed = draft && draft.join('\n') !== saved.join('\n');
  const add = () => {
    const parts = input.split(/[,،]/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    setDraft([...new Set([...list, ...parts])]);
    setInput('');
    setStatus('');
  };
  const save = async () => {
    setStatus('saving');
    try {
      await saveTags(pickKey, draft);
      setDraft(null);
      setStatus('saved');
    } catch (e) {
      setStatus(e.message === 'token' ? t('tagNoToken') : t('tagSaveFail', { e: e.message }));
    }
  };

  return (
    <div className="tagbox tagbox-edit" data-hl-skip>
      <div className="chips">
        <span className="tagbox-label">{t('tagLabel')}</span>
        {list.map((s) => (
          <button key={s} type="button" className="chip tag on" title={t('tagRemove')} onClick={() => setDraft(list.filter((x) => x !== s))}>
            {s} ✕
          </button>
        ))}
        <input
          className="tagbox-input"
          list={listId}
          value={input}
          placeholder={t('tagAdd')}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <datalist id={listId}>
          {allSubjects(tags).filter((s) => !list.includes(s)).map((s) => <option key={s} value={s} />)}
        </datalist>
        <button type="button" className="chip" onClick={add} disabled={!input.trim()}>+</button>
        {changed && (
          <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={status === 'saving'}>
            {status === 'saving' ? t('tagSaving') : t('tagSave')}
          </button>
        )}
      </div>
      {status && status !== 'saving' && <p className={status === 'saved' ? 'admin-note' : 'admin-error'}>{status === 'saved' ? t('tagSaved') : status}</p>}
    </div>
  );
}

// Floating bar with the number of picked prasangs, linking to the builder
export function PickBar({ page, arg }) {
  const { t, num } = useLang();
  const picks = usePicks();
  if (!picks.length || !isAdminUnlocked(CODE_HASH) || !isPravachanUnlocked('builder') || (page === 'enabledisablequizes' && arg === 'builder')) return null;
  return (
    <div className="pickbar">
      <span>{t('pickCount', { n: num(picks.length) })}</span>
      <a className="btn btn-primary" href="#/enabledisablequizes/builder">{t('pickMake')}</a>
    </div>
  );
}
