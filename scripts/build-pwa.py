"""
Convierte la exportación web (npx expo export --platform web) en una app web INSTALABLE (PWA) para iPhone:
ícono en la pantalla de inicio, pantalla completa sin barra del navegador y nombre de la app.
Uso: python3 scripts/build-pwa.py <carpeta_exportada> <ruta_base>
  /gym → GitHub Pages (rama gh-pages) · / → dirección principal, farrachperformance.expo.app (EAS Hosting)
"""
import json, os, shutil, sys
from PIL import Image

out, base = sys.argv[1], sys.argv[2].rstrip('/')
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
logo = Image.open(os.path.join(root, 'assets', 'images', 'logo-farrach-original.jpg')).convert('RGB')
icon = Image.open(os.path.join(root, 'assets', 'icon.png')).convert('RGBA')

# iPhone: ícono cuadrado (iOS redondea las esquinas solo). Se usa el logo con su fondo oscuro.
logo.crop((44, 44, 980, 980)).resize((180, 180), Image.LANCZOS).save(os.path.join(out, 'apple-touch-icon.png'))
for n in (192, 512):
    icon.resize((n, n), Image.LANCZOS).save(os.path.join(out, f'icon-{n}.png'))
logo.crop((44, 44, 980, 980)).resize((512, 512), Image.LANCZOS).save(os.path.join(out, 'icon-maskable-512.png'))

manifest = {
    'name': 'FARRACH PERFORMANCE', 'short_name': 'FARRACH', 'lang': 'es-CR',
    'description': 'Entrenamiento personal boutique: boxeo técnico, fuerza y preparación física.',
    'start_url': f'{base}/', 'scope': f'{base}/', 'display': 'standalone', 'orientation': 'portrait',
    'background_color': '#080808', 'theme_color': '#080808',
    'icons': [
        {'src': f'{base}/icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
        {'src': f'{base}/icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
        {'src': f'{base}/icon-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}
json.dump(manifest, open(os.path.join(out, 'manifest.webmanifest'), 'w'), ensure_ascii=False, indent=2)

# GitHub Pages no permite cabeceras propias: la política de seguridad va en el HTML. Solo se ejecuta código de este sitio
# y solo se conecta con el servidor de la app.
api = json.load(open(os.path.join(root, 'eas.json')))['build']['cliente-apk']['env']['EXPO_PUBLIC_SUPABASE_URL'].rstrip('/')
csp = '; '.join([
    "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
    f"img-src 'self' data: blob: {api}", "media-src 'self' data: blob: https:",
    f"connect-src 'self' {api} {api.replace('https:', 'wss:')}", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'",
])
# Otra página no puede mostrar la app dentro de un marco para engañar al cliente.
open(os.path.join(out, 'marco.js'), 'w').write("if (window.top !== window.self) { document.documentElement.style.display = 'none'; try { window.top.location = window.self.location.href; } catch (e) {} }\n")

head = f'''<link rel="manifest" href="{base}/manifest.webmanifest"/>
<link rel="apple-touch-icon" href="{base}/apple-touch-icon.png"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-title" content="FARRACH"/>
<meta name="apple-mobile-web-app-status-bar-style" content="black"/>
<meta name="theme-color" content="#080808"/>
<meta name="referrer" content="no-referrer"/>
'''
p = os.path.join(out, 'index.html'); html = open(p, encoding='utf-8').read()
if 'manifest.webmanifest' not in html:
    html = html.replace('</head>', head + '</head>', 1)
if 'Content-Security-Policy' not in html:
    html = html.replace('<meta charset="utf-8" />', f'<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="{csp}"/>\n    <script src="{base}/marco.js"></script>', 1)
    assert 'Content-Security-Policy' in html
html = html.replace('<html lang="en">', '<html lang="es-CR">').replace('You need to enable JavaScript to run this app.', 'Activa JavaScript para usar la app.')
open(p, 'w', encoding='utf-8').write(html)
if base:
    shutil.copy(p, os.path.join(out, '404.html'))      # GitHub Pages: las rutas internas abren la app
    open(os.path.join(out, '.nojekyll'), 'w').close()  # GitHub Pages: publica también la carpeta _expo
else:
    # Dirección principal: sin 404.html las rutas internas abren la app. No sube carpetas llamadas node_modules (tipos de letra
    # e íconos), así que se les cambia el nombre en los archivos y en el código.
    src = os.path.join(out, 'assets', 'node_modules')
    if os.path.isdir(src):
        shutil.rmtree(os.path.join(out, 'assets', 'paquetes'), ignore_errors=True)
        os.rename(src, os.path.join(out, 'assets', 'paquetes'))
    for folder, _, files in os.walk(out):
        for f in files:
            if f.endswith(('.js', '.html', '.css', '.json')):
                q = os.path.join(folder, f); t = open(q, encoding='utf-8').read()
                if 'assets/node_modules/' in t:
                    open(q, 'w', encoding='utf-8').write(t.replace('assets/node_modules/', 'assets/paquetes/'))
    open(os.path.join(out, '_headers'), 'w').write("/*\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  ! Access-Control-Allow-Origin\n")
print('PWA lista en', out)
