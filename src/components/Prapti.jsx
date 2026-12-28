import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n.js';
import PickBox from './PickBox.jsx';
import { Highlightable } from './Highlights.jsx';
import PraptiGuide from './PraptiGuide.jsx';
import PraptiVideos from './PraptiVideos.jsx';
import PraptiQuotes from './PraptiQuotes.jsx';
import PraptiBuilder from './PraptiBuilder.jsx';
import { isPraptiDone, setPraptiDone, isAdminUnlocked } from '../storage.js';
import { CODE_HASH } from './Admin.jsx';

const MINUTES = 15;

// Local date as yyyy-mm-dd (not UTC, so the day changes at the user's midnight)
export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Each entry covers from..to (inclusive). Older entries may only have `date`.
const fromOf = (d) => d.from || d.date;
const toOf = (d) => d.to || d.from || d.date;

// Entries newest first
const sortRanges = (days) => [...days].sort((a, b) => fromOf(b).localeCompare(fromOf(a)));

// A range is locked (no tab, never opened) until its start
// date, or always when marked `disabled: true` (content not ready yet).
export const isLocked = (d, today = todayKey()) => !!d.disabled || fromOf(d) > today;

// Entry for a date: the range containing it (or starting on it), else the
// latest one starting before it, else the newest — among unlocked ranges only
export function pickDay(days, date) {
  const sorted = sortRanges(days).filter((d) => !isLocked(d));
  return (
    sorted.find((d) => fromOf(d) <= date && date <= toOf(d)) ||
    sorted.find((d) => fromOf(d) <= date) ||
    sorted[0]
  );
}

function Timer({ dateKey }) {
  const { t, num } = useLang();
  const [left, setLeft] = useState(MINUTES * 60);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(() => isPraptiDone(dateKey));
  const endAt = useRef(null);

  useEffect(() => {
    if (!running) return undefined;
    // Count against a fixed end time so a backgrounded tab doesn't drift
    const id = setInterval(() => {
      const s = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        setRunning(false);
        setDone(true);
        setPraptiDone(dateKey);
      }
    }, 250);
    return () => clearInterval(id);
  }, [running, dateKey]);

  const start = () => {
    endAt.current = Date.now() + left * 1000;
    setRunning(true);
  };
  const reset = () => {
    setRunning(false);
    setLeft(MINUTES * 60);
  };
  const mm = num(String(Math.floor(left / 60)).padStart(2, '0'));
  const ss = num(String(left % 60).padStart(2, '0'));
  const pct = 100 - (left / (MINUTES * 60)) * 100;

  return (
    <section className="prapti-timer">
      <div className="timer-face" style={{ '--pct': `${pct}%` }}>
        <strong>{mm}:{ss}</strong>
        <small>{t('praptiMinutes', { n: MINUTES })}</small>
      </div>
      <div className="timer-actions">
        {!running ? (
          <button className="btn btn-primary" onClick={start} disabled={left === 0}>
            {left === MINUTES * 60 ? t('praptiStart') : t('praptiResume')}
          </button>
        ) : (
          <button className="btn btn-primary" onClick={() => setRunning(false)}>{t('praptiPause')}</button>
        )}
        <button className="btn btn-ghost" onClick={reset}>{t('praptiReset')}</button>
      </div>
      {done && <p className="prapti-done">{t('praptiDoneMsg')}</p>}
    </section>
  );
}

// Hidden while the Harililamrut verses are under review (set true to show the sub-tab and its route).
const SHOW_HARILILAMRUT = false;

// Two sub-tabs: the dated prasangs (#/prapti) and the booklet (#/prapti/guide)
export default function Prapti({ prapti, date }) {
  const { t } = useLang();
  const guide = date === 'guide';
  const videos = date === 'videos';
  const krutarth = date === 'krutarth';
  const hari = SHOW_HARILILAMRUT && date === 'harililamrut';
  // Builder for the next range: unlocked admin only
  const admin = isAdminUnlocked(CODE_HASH);
  const build = admin && date === 'build';
  return (
    <div className="prapti">
      <nav className="chips prapti-tabs prapti-subtabs">
        <a className={guide || videos || krutarth || hari || build ? 'chip' : 'chip on'} href="#/prapti">{t('praptiTabDaily')}</a>
        <a className={guide ? 'chip on' : 'chip'} href="#/prapti/guide">{t('praptiTabGuide')}</a>
        <a className={videos ? 'chip on' : 'chip'} href="#/prapti/videos">{t('praptiTabVideos')}</a>
        <a className={krutarth ? 'chip on' : 'chip'} href="#/prapti/krutarth">{t('praptiTabKrutarth')}</a>
        {SHOW_HARILILAMRUT && <a className={hari ? 'chip on' : 'chip'} href="#/prapti/harililamrut">{t('praptiTabHarililamrut')}</a>}
        {admin && <a className={build ? 'chip on' : 'chip'} href="#/prapti/build">{t('praptiTabBuild')}</a>}
      </nav>
      {build ? <PraptiBuilder /> : guide ? <PraptiGuide /> : videos ? <PraptiVideos /> : krutarth ? <PraptiQuotes file="prapti-krutarth" /> : hari ? <PraptiQuotes file="prapti-harililamrut" /> : <Daily prapti={prapti} date={date} />}
    </div>
  );
}

function Daily({ prapti, date }) {
  const { t, lang } = useLang();
  if (!prapti) return <div className="center-msg">{t('loading')}</div>;
  const today = todayKey();
  const day = pickDay(prapti.days, date || today);
  if (!day) return <div className="center-msg">{t('nothingFound')}</div>;
  // Only open ranges get a tab (newest first, so the current one leads);
  // future/disabled ranges stay hidden until their start date.
  const ranges = sortRanges(prapti.days).filter((d) => !isLocked(d, today));
  const locale = lang === 'gu' ? 'gu-IN' : 'en-GB';
  const fmt = (k, opts) => new Date(`${k}T00:00:00`).toLocaleDateString(locale, opts);
  const rangeLabel = (d, long) => {
    const f = fromOf(d);
    const e = toOf(d);
    const opts = long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' };
    return f === e ? fmt(f, opts) : `${fmt(f, opts)} – ${fmt(e, opts)}`;
  };
  const isCurrent = (d) => fromOf(d) <= today && today <= toOf(d);
  // Timer completion is per day: today while the range is current, else the range's first day
  const doneKey = isCurrent(day) ? today : fromOf(day);

  return (
    <>
      {ranges.length > 0 && (
        <div className="chips prapti-tabs" role="tablist" aria-label={t('praptiRanges')}>
          {ranges.map((d) => (
            <a
              key={fromOf(d)}
              role="tab"
              aria-selected={d === day}
              className={d === day ? 'chip on' : 'chip'}
              href={`#/prapti/${fromOf(d)}`}
            >
              {rangeLabel(d, false)}{isCurrent(d) ? ` · ${t('praptiNow')}` : ''}
            </a>
          ))}
        </div>
      )}

      <section className="hero prapti-hero">
        <p className="hero-kicker">{t('praptiKicker')} · {rangeLabel(day, true)}</p>
        {day.series && <p className="prapti-series">{day.series}</p>}
        <h1>{day.title}</h1>
        {day.subtitle && <p className="hero-sub">{day.subtitle}</p>}
      </section>

      {lang !== 'gu' && <p className="subject-note">{t('praptiGuOnly')}</p>}
      <Highlightable id={`prapti-${fromOf(day)}`} title={day.title}>
      {day.intro && <p className="prapti-intro">{day.intro}</p>}

      <h2 className="prapti-h">{t('praptiPrasangs')}</h2>
      <ol className="prasangs">
        {day.prasangs.map((p, i) => (
          <li key={i} className="prasang">
            <h3>{p.title}</h3>
            <PickBox
              pick={{
                key: `prapti-${fromOf(day)}-${i}`,
                source: `${t('praptiKicker')}: ${day.title}, ${rangeLabel(day, true)}`,
                title: p.title,
                text: [p.text, p.lesson].filter(Boolean).join('\n'),
              }}
            />
            <p>{p.text}</p>
            {p.lesson && <p className="prasang-lesson">{p.lesson}</p>}
          </li>
        ))}
      </ol>

      <h2 className="prapti-h">{t('praptiVichar')}</h2>
      <p className="subject-note" data-hl-skip>{t('praptiHow', { n: MINUTES })}</p>
      <ul className="vichar-list">
        {day.vichar.map((v, i) => <li key={i}>{v}</li>)}
      </ul>
      </Highlightable>

      <Timer key={doneKey} dateKey={doneKey} />

      {day.source && <p className="prapti-source">{t('praptiSource')} {day.source}</p>}
    </>
  );
}
