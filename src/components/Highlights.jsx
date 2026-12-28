import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n.js';
import { HL_COLORS, addHighlight, removeHighlight, getHighlights, useHighlights, toOffset, toRange } from '../highlights.js';

// Highlighter: wrap readable text in <Highlightable id title>. Selecting text inside it
// shows a small colour bar (HighlightBar, mounted once in App); tapping a highlight
// offers to remove it. Highlights are drawn with the CSS Custom Highlight API, so the
// page's DOM (owned by React) is never changed. #/highlights lists them all.
const supported = () => typeof window !== 'undefined' && !!window.CSS?.highlights && typeof window.Highlight === 'function';

// container id -> element, for painting
const containers = new Map();

function paint() {
  if (!supported()) return;
  const byColor = Object.fromEntries(HL_COLORS.map((c) => [c, []]));
  for (const h of getHighlights()) {
    const el = containers.get(h.page);
    if (!el) continue;
    const r = toRange(el, h.start, h.end);
    if (r && byColor[h.color]) byColor[h.color].push(r);
  }
  for (const c of HL_COLORS) window.CSS.highlights.set(`hl-${c}`, new window.Highlight(...byColor[c]));
}

let paintQueued = false;
function queuePaint() {
  if (paintQueued) return;
  paintQueued = true;
  requestAnimationFrame(() => {
    paintQueued = false;
    paint();
  });
}
if (typeof window !== 'undefined') window.addEventListener('highlights-changed', queuePaint);

export function Highlightable({ id, title, className, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    el.dataset.hlTitle = title || '';
    containers.set(id, el);
    queuePaint();
    // Text loaded or re-rendered later (React replaces nodes): draw again
    const mo = new MutationObserver(queuePaint);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    return () => {
      mo.disconnect();
      if (containers.get(id) === el) containers.delete(id);
      queuePaint();
    };
  }, [id, title]);
  return (
    <div ref={ref} data-hl={id} className={className}>
      {children}
    </div>
  );
}

function caretAt(x, y) {
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    return p && { node: p.offsetNode, offset: p.offset };
  }
  if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    return r && { node: r.startContainer, offset: r.startOffset };
  }
  return null;
}

const pageHref = () => window.location.hash || '#/prapti';

export function HighlightBar() {
  const { t } = useLang();
  const [bar, setBar] = useState(null); // { x, y, add?: {...}, remove?: id }

  useEffect(() => {
    let timer;
    const fromSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
      const range = sel.getRangeAt(0);
      const el = (n) => (n.nodeType === 1 ? n : n.parentElement);
      const root = el(range.commonAncestorContainer)?.closest('[data-hl]');
      if (!root) return false;
      const start = toOffset(root, range.startContainer, range.startOffset);
      const end = toOffset(root, range.endContainer, range.endOffset);
      const text = sel.toString().trim();
      if (end <= start || !text) return false;
      const rect = range.getBoundingClientRect();
      setBar({ x: rect.left + rect.width / 2, y: rect.top, add: { page: root.dataset.hl, start, end, text, title: root.dataset.hlTitle || document.title, href: pageHref() } });
      return true;
    };
    const onSelect = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!fromSelection()) setBar((b) => (b?.add ? null : b));
      }, 250);
    };
    const onClick = (e) => {
      if (e.target.closest?.('.hl-bar')) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const root = e.target.closest?.('[data-hl]');
      if (!root) return setBar(null);
      const c = caretAt(e.clientX, e.clientY);
      if (!c || !root.contains(c.node)) return setBar(null);
      const off = toOffset(root, c.node, c.offset);
      const h = getHighlights().find((x) => x.page === root.dataset.hl && x.start <= off && off < x.end);
      setBar(h ? { x: e.clientX, y: e.clientY - 8, remove: h.id } : null);
    };
    const hide = () => setBar(null);
    document.addEventListener('selectionchange', onSelect);
    document.addEventListener('click', onClick);
    window.addEventListener('scroll', hide, { passive: true });
    window.addEventListener('hashchange', hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', onSelect);
      document.removeEventListener('click', onClick);
      window.removeEventListener('scroll', hide);
      window.removeEventListener('hashchange', hide);
    };
  }, []);

  if (!bar) return null;
  const keep = (e) => e.preventDefault(); // keep the selection while tapping the bar
  const style = { left: Math.max(70, Math.min(window.innerWidth - 70, bar.x)), top: Math.max(8, bar.y - 48) };
  return (
    <div className="hl-bar" style={style} onMouseDown={keep} onPointerDown={keep}>
      {bar.add ? (
        HL_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`hl-dot hl-dot-${c}`}
            aria-label={t('hlAdd')}
            title={t('hlAdd')}
            onClick={() => {
              addHighlight({ ...bar.add, color: c });
              window.getSelection()?.removeAllRanges();
              setBar(null);
            }}
          />
        ))
      ) : (
        <button
          type="button"
          className="hl-remove"
          onClick={() => {
            removeHighlight(bar.remove);
            setBar(null);
          }}
        >
          {t('hlRemove')}
        </button>
      )}
    </div>
  );
}

// #/highlights: everything highlighted on this device, newest page first
export default function HighlightsPage() {
  const { t, num } = useLang();
  const list = useHighlights();
  const pages = [];
  const byPage = new Map();
  for (const h of [...list].sort((a, b) => b.created.localeCompare(a.created))) {
    if (!byPage.has(h.page)) {
      byPage.set(h.page, []);
      pages.push(h);
    }
    byPage.get(h.page).push(h);
  }
  return (
    <div className="hl-page">
      <h1>{t('hlTitle')}</h1>
      <p className="admin-note">{t('hlIntro')}</p>
      {!supported() && <p className="admin-error">{t('hlUnsupported')}</p>}
      {!list.length && <p className="center-msg">{t('hlEmpty')}</p>}
      {pages.map((first) => (
        <section key={first.page} className="hl-group">
          <h2>
            <a href={first.href}>{first.title}</a> <small>({num(byPage.get(first.page).length)})</small>
          </h2>
          <ul>
            {byPage.get(first.page)
              .sort((a, b) => a.start - b.start)
              .map((h) => (
                <li key={h.id} className={`hl-item hl-item-${h.color}`}>
                  <span>{h.text}</span>
                  <button type="button" className="chip" onClick={() => removeHighlight(h.id)} aria-label={t('hlRemove')}>✕</button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
