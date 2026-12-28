// Subjects/topics the admin assigns to prasangs while reading them, shared with every
// visitor: public/data/prasang-tags.json = { tags: { "<prasang key>": ["ભક્તિ", …] } }.
// Keys are the PickBox keys (adh-<n>, psm-3-12, own-<id>, pv-<id>-<si>-<ii>,
// prapti-<from>-<i>); Adhiveshan keys drop the language so gu and en share tags.
// The admin's edits are committed through the GitHub contents API (token on the admin
// page); with a token the file is read from GitHub, so a fresh edit shows before Vercel
// has redeployed.
import { useEffect, useState } from 'react';
import { getAdminToken } from './storage.js';
import { ghRead, ghWrite } from './components/Admin.jsx';

const PATH = 'public/data/prasang-tags.json';
const EVENT = 'prasang-tags-changed';
let cache = null;
let loading = null;

export const tagKey = (key) => key.replace(/^adh-(gu|en)-/, 'adh-');

export function loadTags() {
  if (cache) return Promise.resolve(cache);
  if (!loading) {
    const token = getAdminToken();
    loading = (token
      ? ghRead(token, PATH, { tags: {} }).then((r) => r.config)
      : fetch(`/data/prasang-tags.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { tags: {} }))
    )
      .catch(() => ({ tags: {} }))
      .then((j) => {
        cache = { tags: j.tags || {} };
        window.dispatchEvent(new Event(EVENT));
        return cache;
      });
  }
  return loading;
}

export function useTags() {
  const [tags, setTags] = useState(() => cache?.tags || null);
  useEffect(() => {
    const on = () => setTags({ ...cache.tags });
    window.addEventListener(EVENT, on);
    loadTags().then(on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return tags;
}

// Every subject in use, most used first
export function allSubjects(tags) {
  const count = {};
  for (const list of Object.values(tags || {})) for (const s of list) count[s] = (count[s] || 0) + 1;
  return Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b));
}

// Set one prasang's subjects and commit (re-reads the file first, so edits made from
// another tab or device are kept)
export async function saveTags(key, list) {
  const token = getAdminToken();
  if (!token) throw new Error('token');
  const k = tagKey(key);
  const { sha, config } = await ghRead(token, PATH, { tags: {} });
  const tags = { ...(config.tags || {}) };
  if (list.length) tags[k] = list;
  else delete tags[k];
  await ghWrite(token, { tags }, sha, `Prasang tags: ${k} (admin page)`, PATH);
  cache = { tags };
  window.dispatchEvent(new Event(EVENT));
}
