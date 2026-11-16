import re, html, sys, json
src, out = sys.argv[1], sys.argv[2]
s = open(src).read()
cells = re.findall(r'<mxCell ([^>]*?)(?:/>|>(.*?)</mxCell>)', s, re.S)
V, E = {}, []
W = int(re.search(r'pageWidth="(\d+)"', s).group(1))
for attrs, inner in cells:
    a = dict(re.findall(r'(\w+)="([^"]*)"', attrs))
    if a.get('edge') == '1':
        E.append(a); continue
    g = re.search(r'<mxGeometry x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"', inner or '')
    if not g: continue
    a['geo'] = [float(x) for x in g.groups()]
    V[a['id']] = a
H = max(v['geo'][1] + v['geo'][3] for v in V.values()) + 30
divs, paths = [], []
for v in V.values():
    x, y, w, h = v['geo']; st = v.get('style', ''); label = html.unescape(v.get('value', ''))
    sd = dict(kv.split('=', 1) for kv in st.split(';') if '=' in kv)
    if st.startswith('text'):
        css = f"font-size:{sd.get('fontSize','12')}px;{'font-weight:bold;' if sd.get('fontStyle')=='1' else ''}text-align:{sd.get('align','center')};display:flex;align-items:center;justify-content:{'flex-start' if sd.get('align')=='left' else 'center'};"
    else:
        dashed = 'dashed' if sd.get('dashed') == '1' else 'solid'
        bw = sd.get('strokeWidth', '1')
        border = 'none' if sd.get('strokeColor') == 'none' else f"{bw}px {dashed} {sd.get('strokeColor')}"
        css = f"background:{sd.get('fillColor','#fff')};border:{border};border-radius:8px;color:{sd.get('fontColor','#111')};font-size:{sd.get('fontSize','12')}px;display:flex;align-items:center;justify-content:center;text-align:center;padding:4px 6px;box-sizing:border-box;line-height:1.3;"
    divs.append(f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;{css}"><div>{label}</div></div>')
for e in E:
    a, b = V[e['source']], V[e['target']]
    sx = a['geo'][0] + a['geo'][2] / 2; sy = a['geo'][1] + a['geo'][3]
    tx = b['geo'][0] + b['geo'][2] / 2; ty = b['geo'][1]
    my = ty - 26
    sd = dict(kv.split('=', 1) for kv in e['style'].split(';') if '=' in kv)
    dash = 'stroke-dasharray="5,4"' if sd.get('dashed') == '1' else ''
    col = sd.get('strokeColor'); sw = sd.get('strokeWidth', '1')
    paths.append((0 if dash else 1, f'<path d="M{sx},{sy} V{my} H{tx} V{ty-1}" fill="none" stroke="{col}" stroke-width="{sw}" {dash} marker-end="url(#{"g" if not dash else "d"})"/>'))
paths = [p for _, p in sorted(paths, key=lambda z: z[0])]
doc = f'''<!doctype html><html><head><meta charset="utf-8"><style>body{{margin:0;font-family:Arial,Helvetica,sans-serif;background:#fff}}</style></head><body>
<div style="position:relative;width:{W}px;height:{H}px">
<svg width="{W}" height="{H}" style="position:absolute;left:0;top:0">
<defs><marker id="g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10z" fill="#2e7d32"/></marker>
<marker id="d" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10z" fill="#b0b0b0"/></marker></defs>
{''.join(paths)}</svg>{''.join(divs)}</div></body></html>'''
open(out, 'w').write(doc)
print(W, H)
