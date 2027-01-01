#!/usr/bin/env python3
# Builds the self-contained Radio-Modulation-Playground.html.
import os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
rd = lambda p: open(p, encoding='utf-8').read()
css = rd('reference/ics214.css').split('\n')
base = '\n'.join(css[0:258])
shared = '\n'.join(css[344:])
head = '''<!DOCTYPE html>
<!-- Radio Modulation Playground v1.0.0. GPL-3.0. -->
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="author" content="lambdadriver">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" id="metaTheme" content="#0f1419">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Radio Modulation Playground</title>
<style>
/* Shell styles from ICS 214 Activity Log v4.18 (COMU Field Logs shared shell) */
'''
html = head + base + '\n' + shared + '\n' + rd('src/extra.css') + '\n</style>\n</head>\n<body>\n' + rd('src/body.html') + '\n<script>\n' + rd('src/app.js') + '\n</script>\n</body>\n</html>\n'
open('Radio-Modulation-Playground.html', 'w', encoding='utf-8').write(html)
print('built', len(html))
