// Text the reader highlighted, kept only in this browser:
// [{ id, page, start, end, text, color, title, href, created }]
// page = the Highlightable container id; start/end = character offsets in that
// container's text (skipping [data-hl-skip] parts such as tag boxes).
import { useEffect, useState } from 'react';

const KEY = 'vachanamrut-quiz:highlights';
const EVENT = 'highlights-changed';
export const HL_COLORS = ['yellow', 'green', 'pink'];

export function getHighlights() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function write(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function addHighlight(h) {
  // A new highlight replaces any it overlaps on the same page
  const rest = getHighlights().filter((x) => x.page !== h.page || x.end <= h.start || x.start >= h.end);
  write([...rest, { ...h, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, created: new Date().toISOString() }]);
}

export function removeHighlight(id) {
  write(getHighlights().filter((x) => x.id !== id));
}

export function useHighlights() {
  const [list, setList] = useState(getHighlights);
  useEffect(() => {
    const on = () => setList(getHighlights());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener('storage', on);
    };
  }, []);
  return list;
}

// --- text offsets inside a container ---
const textNodes = (root) => {
  const out = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('[data-hl-skip]') && root.contains(n.parentElement.closest('[data-hl-skip]')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(n);
  return out;
};

// Offset of a boundary point (node, offset) in the container's counted text
export function toOffset(root, node, offset) {
  const point = document.createRange();
  point.setStart(node, offset);
  let n = 0;
  for (const t of textNodes(root)) {
    if (t === node) return n + offset;
    if (point.comparePoint(t, t.length) <= 0) n += t.length;
    else break;
  }
  return n;
}

export function toRange(root, start, end) {
  const nodes = textNodes(root);
  const range = document.createRange();
  let n = 0;
  let started = false;
  for (const t of nodes) {
    const len = t.length;
    if (!started && start <= n + len) {
      range.setStart(t, start - n);
      started = true;
    }
    if (started && end <= n + len) {
      range.setEnd(t, end - n);
      return range;
    }
    n += len;
  }
  return null;
}
