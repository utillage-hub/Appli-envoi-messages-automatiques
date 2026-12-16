#!/usr/bin/env python3
"""Fabrique l'artefact de démonstration : une seule page HTML autonome, même source que l'appli
(web/), avec un faux pont Android (contacts fictifs, aucun SMS envoyé). Sortie : build/index.html"""
import os, re
ici = os.path.dirname(os.path.abspath(__file__))
web = os.path.join(ici, '..', '..', 'web')
lire = lambda p: open(p, encoding='utf-8').read()

html = lire(os.path.join(web, 'index.html'))
css = lire(os.path.join(web, 'style.css')) + """
.demo { background: var(--texte); color: var(--fond); padding: 8px 16px; font-size: 13px; text-align: center; }
.demo strong { font-weight: 700; }
html, body { height: 100%; } #app { height: 100vh; height: 100dvh; }
"""
html = html.replace('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
                    '<meta name="viewport" content="width=device-width, initial-scale=1">')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '</style>')
html = html.replace('<div id="app">', '<div id="app">\n  <div class="demo" role="note"><strong>Version démonstration.</strong> Contacts fictifs, aucun message n\'est envoyé : tout est simulé.</div>')
def script(nom):
    return '<script>\n' + lire(nom).replace('</script>', '<\\/script>') + '\n</script>'
# Tous les scripts de web/index.html sont recopiés tels quels ; le faux pont (tests/mock-pont.js) passe en premier.
def en_ligne(m):
    return script(os.path.join(web, m.group(1)))
html = re.sub(r'<script src="([^"]+)"></script>', en_ligne, html)
html = html.replace('<script>\n/*', script(os.path.join(ici, '..', '..', 'tests', 'mock-pont.js')) + '\n<script>NBEnvoiMock.amorcerHistorique();</script>\n<script>\n/*', 1)
html = html.replace('</body>', "<script>document.addEventListener('keydown',function(e){if(e.key==='Escape'&&window.auRetour)window.auRetour();});</script>\n</body>")
os.makedirs(os.path.join(ici, 'build'), exist_ok=True)
sortie = os.path.join(ici, 'build', 'index.html')
open(sortie, 'w', encoding='utf-8').write(html)
print(sortie, len(html), 'octets')
