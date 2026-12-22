// Builds the verified reference texts used by the pravachan builder, so every quoted line
// and its number come from the source and never from the AI:
//   public/data/refs/vachanamrut.json   [[ref, text]] one entry per paragraph (from scripts/.cache)
//   public/data/refs/vato.json          [[ref, category, text]] Swami ni Vato (anirdesh)
//   public/data/refs/shikshapatri.json  [[ref, shlok, meaning]] (anirdesh)
//   public/data/refs/diksha.json        [[ref, shlok, meaning]] Satsang Diksha (anirdesh)
//   public/data/refs/gita.json          [[ref, shlok, english]] Bhagavad Gita; shlok moved from
//                                       Devanagari to Gujarati script, English only for searching
//   public/data/refs/yogigita.json      [[ref, text]] Yogi Gita (anirdesh)
//   public/data/refs/bhaktachintamani.json [[ref, text]] Bhaktachintamani, 4 verses a passage (anirdesh)
// Gujarati only. Run `npm run fetch-text` first. Downloads are cached in scripts/.cache/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_VACHNOS } from './vachnos.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const CACHE = path.join(here, '.cache');
const OUT = path.join(root, 'public', 'data', 'refs');
fs.mkdirSync(OUT, { recursive: true });

const UA = { 'User-Agent': 'Mozilla/5.0 (vachanamrut-quiz build script)' };
const gu = (n) => String(n).replace(/\d/g, (d) => '૦૧૨૩૪૫૬૭૮૯'[d]);
const decode = (s) =>
  s
    .replace(/<sup>[\s\S]*?<\/sup>/g, '') // footnote markers
    .replace(/<\/p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&emsp;|&ensp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

async function cached(file, url, init) {
  const f = path.join(CACHE, file);
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  let res;
  let body;
  for (let attempt = 1; ; attempt++) {
    try {
      res = await fetch(url, { ...init, headers: { ...UA, ...init?.headers } });
      body = await res.text();
      break;
    } catch (e) {
      // the server sometimes closes the connection
      if (attempt >= 4) throw e;
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
  // get-vato.php answers 400 past the last vat of a prakaran
  if (!res.ok && res.status !== 400) throw new Error(`${url}: HTTP ${res.status}`);
  fs.writeFileSync(f, res.ok ? body : '[]');
  await new Promise((r) => setTimeout(r, 600)); // be polite to the server
  return res.ok ? body : '[]';
}
const write = (name, data) => {
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data));
  console.log(name, data.length, 'entries');
};

// Vachanamrut
const data = JSON.parse(fs.readFileSync(path.join(root, 'public', 'data', 'quizzes.json'), 'utf8'));
const refByNo = new Map(data.vachanamruts.map((v) => [v.vachno, v.ref]));
write(
  'vachanamrut.json',
  ALL_VACHNOS.flatMap((n) => {
    const ref = refByNo.get(n);
    if (!ref) throw new Error(`no reference name for vachno ${n}`);
    return fs
      .readFileSync(path.join(CACHE, `${n}.txt`), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((text) => [`વચનામૃત ${ref}`, text]);
  })
);

// Swami ni Vato: 7 prakarans, 10 vato a request
const vato = [];
for (let p = 1; p <= 7; p++) {
  let count = 0;
  for (let beg = 1; ; beg += 10) {
    const list = JSON.parse(
      await cached(`vato-${p}-${beg}.json`, 'https://www.anirdesh.com/vato/get-vato.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `prakaran=${p}&beg=${beg}&increment=10&sortby=no`,
      })
    );
    if (!Array.isArray(list) || !list.length) break;
    for (const v of list) {
      if (v.prakaran !== p || v.no !== ++count) throw new Error(`vato ${p}/${count}: got ${v.prakaran}/${v.no}`);
      vato.push([`સ્વામીની વાતો ${gu(p)}/${gu(v.no)}`, v.category_gu || '', decode(v.text_gu)]);
    }
    if (list.length < 10) break;
  }
  if (!count) throw new Error(`no vato in prakaran ${p}`);
  console.log('prakaran', p, count);
}
write('vato.json', vato);

// Shikshapatri: 212 shlok, 10 a page. The cards are numbered within the site's whole shlok
// collection, where Shikshapatri runs from 139 to 350 (139 is its shlok 1).
const shlok = new Map();
for (let beg = 1; beg <= 212; beg += 10) {
  const html = await cached(
    `shikshapatri-${beg}.html`,
    `https://www.anirdesh.com/kirtan/shloks.php?by=Granth_Trans&Granth_Trans=Shikshapatri&beg=${beg}`
  );
  for (const card of html.split('class="modern-kirtan-card"').slice(1)) {
    const no = Number(card.match(/modern-card-title">\s*Shlok (\d+)/)?.[1]) - 138;
    const sa = card.match(/<div class="shlok_text_gu">([\s\S]*?)<\/div>/)?.[1];
    const meaning = card.match(/<div class="shlok_meaning_gu">([\s\S]*?)<\/div>/)?.[1];
    if (!no || !sa || !meaning) throw new Error(`shikshapatri page ${beg}: card not understood`);
    shlok.set(no, [`શિક્ષાપત્રી શ્લોક ${gu(no)}`, decode(sa), decode(meaning)]);
  }
}
const missing = Array.from({ length: 212 }, (_, i) => i + 1).filter((n) => !shlok.has(n));
if (missing.length) throw new Error(`shikshapatri missing: ${missing.join(', ')}`);
write('shikshapatri.json', Array.from({ length: 212 }, (_, i) => shlok.get(i + 1)));

// Satsang Diksha: 315 shlok, 5 a page
const diksha = [];
for (let beg = 1; beg <= 315; beg += 5) {
  const html = await cached(`diksha-${beg}.html`, `https://www.anirdesh.com/diksha/index.php?shlok=${beg}&increment=5`);
  for (const [, no, card] of html.matchAll(/id="shlok_wrap_(\d+)"([\s\S]*?)(?=id="shlok_wrap_\d+"|$)/g)) {
    if (Number(no) > 315) continue; // the closing colophon
    const sa = card.split('id="gujarati_sans_html_')[1]?.split('id="sanskrit_trans_html_')[0];
    const lines = [...(sa || '').matchAll(/<p class="shlok_gu">([\s\S]*?)<\/p>/g)].map((m) => decode(m[1]));
    // Every paragraph of the Gujarati block except footnotes: mantra shlok have no prose meaning
    const gujarati = card.split('id="gujarati_html_')[1]?.split('id="gujarati_trans_html_')[0] || '';
    const meaning = [...gujarati.matchAll(/<p class="(?!fn)[a-z_]+">[\s\S]*?<\/p>/g)].map((m) => m[0]).join('');
    if (Number(no) !== diksha.length + 1 || !lines.length || !meaning) throw new Error(`diksha ${no}: not understood`);
    diksha.push([`સત્સંગ દીક્ષા શ્લોક ${gu(no)}`, lines.join('\n'), decode(meaning)]);
  }
}
if (diksha.length !== 315) throw new Error(`diksha: ${diksha.length} shlok`);
write('diksha.json', diksha);

// Bhagavad Gita: 18 chapters
const toGujarati = (s) => s.replace(/[\u0900-\u0963\u0966-\u097F]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x180));
const GITA_COUNTS = [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 34, 27, 20, 24, 28, 78];
const gita = [];
for (let ch = 1; ch <= 18; ch++) {
  const html = await cached(`gita-${ch}.html`, `https://www.anirdesh.com/gita/index.php?page=chapter_${ch}`);
  const found = [];
  for (const part of html.split('class="shloka_no"').slice(1)) {
    const no = part.match(/Shlok \d+\.(\d+)/)?.[1];
    const lines = [...part.matchAll(/<p class="sanskrit">([\s\S]*?)<\/p>/g)].map((m) => toGujarati(decode(m[1])));
    const english = [...part.matchAll(/<p class="translation">([\s\S]*?)<\/p>/g)].map((m) => decode(m[1])).join(' ');
    if (!no || !lines.length) throw new Error(`gita ${ch}: shlok not understood`);
    found.push({ no: Number(no), text: lines.join('\n'), english });
  }
  if (!found.length) throw new Error(`gita: no shlok in chapter ${ch}`);
  // The site prints some shlok together under the first number: name the whole range
  found.forEach((x, i) => {
    const end = i + 1 < found.length ? found[i + 1].no - 1 : GITA_COUNTS[ch - 1];
    const ref = `ભગવદ્ ગીતા ${gu(ch)}/${gu(x.no)}${end > x.no ? `-${gu(end)}` : ''}`;
    gita.push([ref, x.text, x.english]);
  });
}
write('gita.json', gita);

// Yogi Gita: the site does not number its passages, so the reference names the part only
const yogi = [];
for (const [page, name] of [['hrudayni_vato', 'હૃદયની વાતો'], ['jivan_bhavana', 'જીવન ભાવના']]) {
  const html = await cached(`yogigita-${page}.html`, `https://www.anirdesh.com/yogi-gita/index.php?page=${page}`);
  const blocks = [...html.matchAll(/<div class="gu_text">([\s\S]*?)<\/div>/g)].map((m) => decode(m[1])).filter(Boolean);
  if (!blocks.length) throw new Error(`yogi gita ${page}: nothing found`);
  yogi.push(...blocks.map((text) => [`યોગી ગીતા — ${name}`, text]));
}
write('yogigita.json', yogi);

// Bhaktachintamani: 164 prakaran (anirdesh). Verses are numbered inside each prakaran; the
// text is cut into passages of up to 4 numbered verses, named by prakaran, title and verse range
const chintamani = [];
for (let p = 1; p <= 164; p++) {
  const html = await cached(`chintamani-${p}.html`, `https://www.anirdesh.com/chintamani/index.php?lang=gu&prakaran=${p}`);
  const title = html.match(/<h1 class="prakaran-title-uni"[^>]*>([\s\S]*?)<\/h1>/)?.[1];
  const body = html.match(/<div class="prakaran-text-uni" id="text_gu_display">([\s\S]*?)<\/div>/)?.[1];
  if (!title || !body) throw new Error(`chintamani ${p}: not understood`);
  const name = decode(title).replace(/^પ્રકરણ\s*[^:]*:\s*/, '').trim();
  let lines = [];
  const flush = (from, to) => {
    if (!lines.length) return;
    chintamani.push([`ભક્તચિંતામણિ પ્રકરણ ${gu(p)}${name ? ` (${name})` : ''} — પદ ${gu(from)}${to > from ? `-${gu(to)}` : ''}`, lines.join('\n')]);
    lines = [];
  };
  let first = null;
  let last = null;
  let count = 0;
  for (const m of body.matchAll(/<p class="line_uni verse-line">([\s\S]*?)<\/p>/g)) {
    const text = decode((m[1].match(/<span class="verse-text">([\s\S]*?)<\/span>/) || [])[1] || '');
    if (!text) continue;
    lines.push(text);
    const no = m[1].match(/<span class="verse-number">\s*([^<\s]+)\s*<\/span>/)?.[1];
    if (no) {
      const n = Number(no.replace(/[૦-૯]/g, (d) => '૦૧૨૩૪૫૬૭૮૯'.indexOf(d)));
      if (!Number.isFinite(n)) throw new Error(`chintamani ${p}: verse number ${no}`);
      first ??= n;
      last = n;
      if (++count % 4 === 0) {
        flush(first, last);
        first = null;
      }
    }
  }
  if (lines.length) flush(first ?? last ?? 0, last ?? 0);
  if (!count) throw new Error(`chintamani ${p}: no numbered verse`);
}
write('bhaktachintamani.json', chintamani);
