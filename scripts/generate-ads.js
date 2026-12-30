/* global __dirname */
// Imágenes para anuncios (Instagram y Facebook). Uso: node scripts/generate-ads.js → store/anuncios/
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..'); const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(root, f)).toString('base64');
const font = (w) => `@font-face{font-family:I;font-weight:${w};src:url(data:font/otf;base64,${fs.readFileSync(`/usr/share/fonts/opentype/inter/Inter-${{ 400: 'Regular', 600: 'SemiBold', 900: 'Black' }[w]}.otf`).toString('base64')})}`;
const FORMATS = [
  { name: 'anuncio-publicacion', w: 1080, h: 1350, cy: 250, r: 165, top: 530, qr: true },
  { name: 'anuncio-historia', w: 1080, h: 1920, cy: 520, r: 190, top: 830, qr: false },
];
// Esquina del ring: el logo es la almohadilla del poste y las cuerdas salen hacia los lados.
const ring = ({ w, cy, r }) => [-0.62, 0, 0.62].map((k, i) => {
  const y = cy + k * r, e = cy + k * r * 2.3 + r * 0.25, t = 13;
  const rope = (x0, x1) => `<path d="M${x0} ${y - 5} L${x1} ${e - t} L${x1} ${e + t} L${x0} ${y + 5}Z" fill="url(#g${x1 ? 'r' : 'l'})"/>`;
  return rope(w / 2, 0) + rope(w / 2, w);
}).join('');
const html = (f) => `<style>${[400, 600, 900].map(font).join('')}
*{box-sizing:border-box;margin:0}body{width:${f.w}px;height:${f.h}px;background:#080808;color:#fff;font-family:I;position:relative;overflow:hidden;text-align:center}
svg,.glow{position:absolute;inset:0}.glow{background:radial-gradient(circle at 50% ${f.cy}px,rgba(201,166,107,.38),rgba(201,166,107,.08) 32%,transparent 55%)}
.logo{position:absolute;left:50%;top:${f.cy - f.r}px;width:${2 * f.r}px;height:${2 * f.r}px;margin-left:-${f.r}px;border-radius:50%;box-shadow:0 0 0 4px #C9A66B,0 24px 80px #000}
main{position:absolute;top:${f.top}px;left:70px;right:70px}
h1{font-weight:900;font-size:106px;line-height:1.02;letter-spacing:-4px;white-space:nowrap}h1 b{color:#C9A66B;font-weight:900}
.sub{font-size:38px;line-height:1.35;margin-top:28px;color:#e4e4e4}
.row{display:flex;align-items:center;justify-content:space-between;text-align:left;margin-top:42px;gap:36px}
.story .row{justify-content:center;text-align:center;margin-top:64px}
.price{font-weight:900;font-size:128px;line-height:1;letter-spacing:-4px;color:#C9A66B}.price i{font-style:normal;font-size:44px;letter-spacing:0;color:#fff;margin-left:14px}
.who{font-weight:600;font-size:38px;margin-top:12px}
.qr{width:236px;height:236px;border-radius:14px;flex:none}
.url{margin-top:44px;background:#C9A66B;color:#080808;font-weight:900;font-size:43px;padding:27px 0;border-radius:18px}
</style><body class="${f.qr ? '' : 'story'}"><div class="glow"></div>
<svg width="${f.w}" height="${f.h}"><defs><linearGradient id="gl" x1="1" x2="0"><stop stop-color="#C9A66B"/><stop offset="1" stop-color="#4a3c25"/></linearGradient><linearGradient id="gr"><stop stop-color="#C9A66B"/><stop offset="1" stop-color="#4a3c25"/></linearGradient></defs>${ring(f)}</svg>
<img class="logo" src="${uri('assets/icon.png')}">
<main><h1>BOXEO TÉCNICO<br><b>Y FUERZA</b></h1><p class="sub">Con un coach que te entiende y te cuida.<br>No necesitas experiencia.</p>
<div class="row"><div><div class="price">₡2.500<i>al mes</i></div><div class="who">Para 1 o 2 personas. Ven en pareja.</div></div>${f.qr ? `<img class="qr" src="${uri('apk/qr/qr-clientes.png')}">` : ''}</div>
<div class="url">farrachperformance.expo.app</div></main></body>`;
(async () => {
  const b = await chromium.launch();
  for (const f of FORMATS) {
    const p = await b.newPage({ viewport: { width: f.w, height: f.h } });
    await p.setContent(html(f)); await p.evaluate(() => document.fonts.ready);
    console.log(f.name, await p.evaluate(() => { const m = document.querySelector('main').getBoundingClientRect(); return { fin: Math.round(m.bottom), ancho: [...document.querySelectorAll('h1,.price,.who,.url')].map((e) => e.scrollWidth) }; }));
    await p.screenshot({ path: path.join(root, 'store/anuncios', f.name + '.png') });
  }
  await b.close();
})();
