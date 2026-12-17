#!/usr/bin/env python3
"""Χτίζει το dist/ (έκδοση πολλών αρχείων για Vercel/GitHub) από τα parts/.

index.html  → κεφαλίδα με συμπιεσμένο CSS, μικρότερα λογότυπα, 4 <script src>
js/*.js     → core, views, admin, actions (χωρίς το IIFE περιτύλιγμα, με 'use strict')
config.js   → αντίγραφο του τοπικού site/config.js για δοκιμές (στο Vercel παράγεται από tools/make-config.js)
vercel.json → αντιγράφεται από το site/
"""
import json, pathlib, re, shutil
root = pathlib.Path(__file__).parent
dist = root / 'dist'
(dist / 'js').mkdir(parents=True, exist_ok=True)
uris = json.loads(open('/tmp/uris-small.json', encoding='utf-8').read())
head = (root / 'parts/01-head.html').read_text(encoding='utf-8')
head = head.replace('__LOGO_FULL__', uris['full']).replace('__LOGO_MARK__', uris['mark']).replace('__FAVICON__', uris['fav'])

def min_css(css):
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    css = re.sub(r'\s*\n\s*', '', css)
    css = re.sub(r'\s*([{};:,>])\s*', r'\1', css)
    return css.replace(';}', '}')

m = re.search(r'<style>(.*?)</style>', head, flags=re.S)
head = head[:m.start()] + '<style>' + min_css(m.group(1)) + '</style>' + head[m.end():]
# συμπίεση κενών του HTML εκτός των data URIs (που δεν έχουν κενά έτσι κι αλλιώς)
head = re.sub(r'\n\s*', ' ', head).strip()
html = head + '<script src="js/core.js"></script><script src="js/views.js"></script><script src="js/admin.js"></script><script src="js/actions.js"></script></body></html>\n'
(dist / 'index.html').write_text(html, encoding='utf-8')

names = {'parts/02-core.js': 'core.js', 'parts/03-views.js': 'views.js', 'parts/04-admin.js': 'admin.js', 'parts/05-actions.js': 'actions.js'}
for src, out in names.items():
    js = (root / src).read_text(encoding='utf-8')
    js = re.sub(r"^\s*\(\(\)\s*=>\s*\{\s*'use strict';\s*", '', js)
    js = re.sub(r"\s*\}\)\(\);\s*$", '\n', js)
    (dist / 'js' / out).write_text("'use strict';\n" + js.lstrip('\n'), encoding='utf-8')
if (root / 'config.js').exists(): shutil.copy(root / 'config.js', dist / 'config.js')  # μόνο για τοπικό έλεγχο· στο repo δεν μπαίνει
shutil.copy(root / 'dist' / 'vercel.json', dist / 'vercel.json') if not (dist / 'vercel.json').exists() else None
print('dist/index.html', len(html.encode('utf-8')), 'bytes;', {k: (dist / 'js' / v).stat().st_size for k, v in names.items()})
