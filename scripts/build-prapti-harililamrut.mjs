// Builds public/data/prapti-harililamrut.json (the "હરિલીલામૃતમાં પ્રાપ્તિ" sub-tab of Prapti no Vichar)
// from the verses cached by fetch-harililamrut.mjs. First pass: a verse is picked by keyword and put
// in the FIRST matching theme below; verses are copied exactly. Run: node scripts/build-prapti-harililamrut.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VISHRAMS } from './fetch-harililamrut.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(here, '.cache', 'harililamrut');
const gu = (n) => String(n).replace(/\d/g, (d) => '૦૧૨૩૪૫૬૭૮૯'[d]);

// theme title -> pattern; order = priority
const THEMES = [
  ['અલભ્ય લાભ (જે બીજે ક્યાંય નથી મળતો)', /અલભ્ય|સુલભ્ય/],
  ['કૃતાર્થપણું', /કૃતાર્થ|કૃતકૃત્ય/],
  ['દુર્લભ પ્રાપ્તિ (દેવોને પણ દુર્લભ)', /દુર્લભ/],
  ['પ્રભુની પ્રાપ્તિ', /પ્રાપ્તિ/],
  ['ભક્તોનાં ભાગ્ય', /ભાગ્ય/],
];
// false positives: money / fruit of a deed / loss, not the attainment of God
const SKIP = /ધનપ્રાપ્તિ|ફળપ્રાપ્તિ|નાશ પ્રાપ્તિ|પાર્શ્વમણિને/;

const out = THEMES.map(([title]) => ({ title, items: [] }));
for (let k = 1; k <= VISHRAMS.length; k++) {
  for (let v = 1; v <= VISHRAMS[k - 1]; v++) {
    const verses = JSON.parse(fs.readFileSync(path.join(CACHE, `${k}-${v}.json`), 'utf8'));
    for (const vs of verses) {
      const text = vs.lines.join('\n');
      if (SKIP.test(text)) continue;
      const i = THEMES.findIndex(([, re]) => re.test(text));
      if (i < 0) continue;
      out[i].items.push({ ref: `કળશ ${gu(k)}, વિશ્રામ ${gu(v)}${vs.no ? ', ' + vs.no : ''}`, text });
    }
  }
}
const lines = out.map(
  (s) => `    {\n      "title": ${JSON.stringify(s.title)},\n      "items": [\n${s.items.map((i) => '        ' + JSON.stringify(i)).join(',\n')}\n      ]\n    }`,
);
fs.writeFileSync(
  path.join(here, '..', 'public', 'data', 'prapti-harililamrut.json'),
  `{\n  "source": "શ્રીહરિલીલામૃત — anirdesh.com",\n  "sections": [\n${lines.join(',\n')}\n  ]\n}\n`,
);
console.log(out.map((s) => `${s.title}: ${s.items.length}`).join('\n'));
