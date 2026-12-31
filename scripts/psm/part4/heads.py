import json, csv, difflib, statistics, sys; sys.stdout.reconfigure(encoding='utf-8')
csv.field_size_limit(10**7)
def letters(s): return ''.join(c for c in s if 'અ' <= c <= 'હ' or c == '૦')
T = [letters(t) for t in json.load(open('titles.json', encoding='utf8')).values()]
S = json.load(open('sections.json', encoding='utf8'))
T += [letters(s['title']) for s in S]
out = []
for i in range(91, 676):
    L = {}
    for r in csv.DictReader(open(f'tsv/p{i:03d}.tsv', encoding='utf8', errors='replace'), delimiter='\t', quoting=csv.QUOTE_NONE):
        if r['level'] != '5' or not r['text'].strip(): continue
        k = (r['block_num'], r['par_num'], r['line_num']); x, y, w, h = (int(r[c]) for c in ('left', 'top', 'width', 'height'))
        v = L.setdefault(k, {'w': [], 'h': [], 'x0': x, 'x1': x + w, 'y': y, 'c': []})
        v['w'].append(r['text']); v['h'].append(h); v['x0'] = min(v['x0'], x); v['x1'] = max(v['x1'], x + w); v['c'].append(float(r['conf']))
    ls = sorted(L.values(), key=lambda v: v['y'])
    wide = [v for v in ls if v['x1'] - v['x0'] > 900]
    if not wide: continue
    margin = statistics.median(v['x0'] for v in wide)
    for n, v in enumerate(ls):
        t = ' '.join(v['w']); lt = letters(t)
        if not (6 <= len(lt) <= 40) or t.rstrip()[-1] in '.,;:’\'”"' or v['x1'] - v['x0'] > 850 or v['x0'] > margin + 60 or n == 0: continue
        gap = v['y'] - ls[n - 1]['y']
        if gap < 95 or statistics.mean(v['c']) < 60: continue
        if any(difflib.SequenceMatcher(None, lt, x).ratio() > 0.8 for x in T): continue
        out.append((i, gap, t))
for o in out: print(*o)
print(len(out))
