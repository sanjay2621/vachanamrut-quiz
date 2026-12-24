// Refreshes scripts/guruhari-videos.json ([{ id, title }]) from the Guruhari Ashirwad YouTube
// playlist, in playlist order (newest first). No API key: reads the public playlist page and
// follows its continuation pages through YouTube's web endpoint. Videos already in the file
// that the playlist no longer lists (made private or removed) are kept at their old place
// so saved links keep working. Run: npm run fetch-videos, then npm run build-videos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(here, 'guruhari-videos.json');
const PLAYLIST = 'PLOX7n0cygMYA19eaokQqliIzEhz--1BoK';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

function collect(node, videos, tokens) {
  if (!node || typeof node !== 'object') return;
  if (node.playlistVideoRenderer) {
    const r = node.playlistVideoRenderer;
    const title = (r.title?.runs || []).map((x) => x.text).join('') || r.title?.simpleText || '';
    if (r.videoId && title) videos.push({ id: r.videoId, title });
    return;
  }
  if (node.continuationItemRenderer) {
    // The token sits at continuationCommand.token, sometimes wrapped in a commandExecutorCommand
    const json = JSON.stringify(node.continuationItemRenderer.continuationEndpoint || {});
    const t = json.match(/"continuationCommand":\{"token":"([^"]+)"/);
    if (t) tokens.push(t[1]);
    return;
  }
  for (const k in node) collect(node[k], videos, tokens);
}

const res = await fetch(`https://www.youtube.com/playlist?list=${PLAYLIST}`, {
  headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
});
if (!res.ok) throw new Error(`playlist page: HTTP ${res.status}`);
const html = await res.text();
const data = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
const ver = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/);
if (!data || !key || !ver) throw new Error('playlist page: layout changed, data not found');

const fetched = [];
let tokens = [];
collect(JSON.parse(data[1]), fetched, tokens);
for (let page = 0; tokens.length && page < 200; page++) {
  const token = tokens.shift();
  const r = await fetch(`https://www.youtube.com/youtubei/v1/browse?key=${key[1]}`, {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: ver[1], hl: 'en', gl: 'US' } },
      continuation: token,
    }),
  });
  if (!r.ok) throw new Error(`continuation page ${page + 1}: HTTP ${r.status}`);
  const next = [];
  collect(await r.json(), fetched, next);
  tokens = next;
}

const seen = new Set();
const list = fetched.filter((v) => !seen.has(v.id) && seen.add(v.id));
const total = html.match(/"stats":\[\{"runs":\[\{"text":"([\d,]+)"/);
if (list.length < 100) throw new Error(`only ${list.length} videos read; not overwriting`);

// Keep videos that dropped off the playlist, right after the video they followed before
const old = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : [];
// A blocked or cut-short read (YouTube throttling, consent page, missing continuation) returns
// fewer videos than we already have: stop without touching the file.
const totalNum = total ? Number(total[1].replace(/,/g, '')) : 0;
if (list.length < old.length * 0.95 || (totalNum && list.length < totalNum * 0.95)) {
  throw new Error(
    `only ${list.length} videos read (file has ${old.length}, YouTube says ${totalNum || '?'}); ` +
      'looks blocked or incomplete, not overwriting',
  );
}
// Reuse the old entry when its title is unchanged (keeps its key order, so no spurious diff)
const oldById = new Map(old.map((o) => [o.id, o]));
const out = list.map((v) => (oldById.get(v.id)?.title === v.title ? oldById.get(v.id) : v));
const added = list.filter((v) => !old.some((o) => o.id === v.id));
let kept = 0;
old.forEach((o, i) => {
  if (seen.has(o.id)) return;
  const prev = old.slice(0, i).reverse().find((p) => out.some((x) => x.id === p.id));
  const at = prev ? out.findIndex((x) => x.id === prev.id) + 1 : 0;
  out.splice(at, 0, o);
  kept++;
});

// Same layout and line endings as before, so a run with no change leaves no diff
const eol = fs.existsSync(FILE) && fs.readFileSync(FILE, 'utf8').includes('\r\n') ? '\r\n' : '\n';
const text = JSON.stringify(out, null, 1).replace(/\n/g, eol);
const before = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : '';
const endsNl = before ? /\r?\n$/.test(before) : true;
fs.writeFileSync(FILE, text + (endsNl ? eol : ''));
console.log(
  `playlist: ${list.length} read${total ? ` (YouTube says ${total[1]})` : ''}, ${added.length} new, ` +
    `${kept} kept from before, ${out.length} in file`,
);
for (const v of added.slice(0, 30)) console.log('  + ' + v.title);
