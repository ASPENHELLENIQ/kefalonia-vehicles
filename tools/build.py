#!/usr/bin/env python3
"""Συναρμολογεί το index.html από τα parts/ και ενσωματώνει το λογότυπο ως data URI."""
import json, pathlib, re
root = pathlib.Path(__file__).parent
uris = json.loads(open('/tmp/uris.json', encoding='utf-8').read())
head = (root / 'parts/01-head.html').read_text(encoding='utf-8')
js = ''.join((root / f).read_text(encoding='utf-8') for f in ['parts/02-core.js', 'parts/03-views.js', 'parts/04-admin.js', 'parts/05-actions.js'])
html = head.replace('__LOGO_FULL__', uris['full']).replace('__LOGO_MARK__', uris['mark']).replace('__FAVICON__', uris['fav'])
html += '\n<script>\n' + js + '\n</script>\n</body>\n</html>\n'
(root / 'index.html').write_text(html, encoding='utf-8')
(root / 'parts/app.js').write_text(js, encoding='utf-8')
print('index.html', len(html.encode('utf-8')), 'bytes; js', len(js), 'chars')
