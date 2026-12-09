/**
 * La «foto» de entrega de la demo: una ilustración propia (una caja de
 * Rico y Más con la compra en la puerta de una casa), hecha con las
 * ilustraciones de productos de assets/img y guardada como JPEG. La usan
 * tools/e2e-recorrido.js para la entrega con foto y, con ella, las capturas.
 * Nada de fotos de terceros ni de personas.
 *
 *   const { fotoEntregaDemo } = require('./foto-entrega-demo');
 *   const archivo = await fotoEntregaDemo(navegador);   // un chromium ya lanzado
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const IMG = path.join(__dirname, '..', 'assets', 'img');

/* Una ilustración de producto sin su fondo (el rectángulo y el círculo claros). */
function producto(nombre) {
  const svg = fs.readFileSync(path.join(IMG, nombre + '.svg'), 'utf8')
    .replace(/<rect width="400" height="400"[^>]*\/>/, '')
    .replace(/<circle cx="200" cy="220" r="170"[^>]*\/>/, '');
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

function escena() {
  const img = (n, estilo) => `<img src="${producto(n)}" style="position:absolute;${estilo}">`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    body{width:960px;height:720px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;position:relative;
      background:linear-gradient(180deg,#efdcae 0%,#e6cf98 62%,#d9bf86 66%)}
    .piso{position:absolute;left:-200px;right:-200px;bottom:0;height:430px;
      background:repeating-conic-gradient(#b5543a 0% 25%,#efe4cc 0% 50%) 0 0/90px 90px;
      transform:perspective(500px) rotateX(48deg);transform-origin:bottom}
    .zocalo{position:absolute;left:0;right:0;top:455px;height:22px;background:#9c7f4f}
    .marco{position:absolute;left:300px;top:40px;width:330px;height:440px;background:#f3ead2;border-radius:165px 165px 0 0;
      box-shadow:inset 0 0 0 14px #e2d3ad}
    .puerta{position:absolute;left:322px;top:62px;width:286px;height:418px;border-radius:143px 143px 0 0;
      background:linear-gradient(90deg,#1f6f73,#2a8a8d 50%,#1f6f73);box-shadow:inset 0 0 0 6px #175457}
    .puerta i{position:absolute;width:98px;height:120px;border:6px solid #175457;border-radius:6px}
    .numero{position:absolute;left:668px;top:140px;width:84px;height:56px;background:#fbf7ea;border:4px solid #272321;
      border-radius:8px;font:700 32px/48px Arial;text-align:center;color:#272321}
    .planta{position:absolute;left:150px;top:380px;width:110px;height:160px}
    .sombra{position:absolute;left:342px;top:612px;width:330px;height:46px;border-radius:50%;background:rgba(0,0,0,.28);filter:blur(8px)}
    .caja{position:absolute;left:350px;top:470px;width:316px;height:170px;background:linear-gradient(180deg,#cfa46a,#b98b50);
      border:5px solid #6f4f27;border-radius:8px}
    .solapa{position:absolute;top:448px;height:34px;background:#d8b17a;border:5px solid #6f4f27;border-radius:6px}
    .cinta{position:absolute;left:350px;top:530px;width:316px;height:54px;background:#B10B16;border-top:4px solid #8a0811;
      border-bottom:4px solid #8a0811;color:#fff;font:italic 700 30px/46px Arial;text-align:center;letter-spacing:.5px}
    .luz{position:absolute;inset:0;background:radial-gradient(ellipse at 45% 35%,rgba(255,255,255,.18),rgba(0,0,0,.22) 85%)}
  </style></head><body>
    <div class="piso"></div><div class="zocalo"></div>
    <div class="marco"></div>
    <div class="puerta"><i style="left:34px;top:120px"></i><i style="left:142px;top:120px"></i>
      <i style="left:34px;top:262px;height:110px"></i><i style="left:142px;top:262px;height:110px"></i></div>
    <div class="numero">214</div>
    <svg class="planta" viewBox="0 0 110 160"><path d="M55 120 C20 90 10 50 30 20 C45 50 50 80 55 120 C60 70 75 40 95 25 C100 60 85 95 55 120" fill="#4f8a3c" stroke="#2f5a22" stroke-width="4"/>
      <path d="M22 118 L88 118 L80 158 L30 158 Z" fill="#b5543a" stroke="#6f3322" stroke-width="4"/></svg>
    <div class="sombra"></div>
    ${img('saco-arroz', 'left:352px;top:338px;width:150px')}
    ${img('aceite', 'left:450px;top:318px;width:130px')}
    ${img('cafe', 'left:535px;top:356px;width:120px')}
    <div class="caja"></div>
    <div class="solapa" style="left:340px;width:170px;transform:rotate(-8deg)"></div>
    <div class="solapa" style="left:508px;width:170px;transform:rotate(7deg)"></div>
    <div class="cinta">Rico y Más</div>
    <div class="luz"></div>
  </body></html>`;
}

/* Dibuja la escena y la guarda como JPEG; devuelve la ruta del archivo. */
async function fotoEntregaDemo(navegador) {
  const f = path.join(os.tmpdir(), 'rym-foto-entrega.jpg');
  const ctx = await navegador.newContext({ viewport: { width: 960, height: 720 }, deviceScaleFactor: 1 });
  try {
    const p = await ctx.newPage();
    await p.setContent(escena(), { waitUntil: 'load' });
    await p.screenshot({ path: f, type: 'jpeg', quality: 82 });
  } finally {
    await ctx.close();
  }
  return f;
}

module.exports = { fotoEntregaDemo };

if (require.main === module) {
  (async () => {
    const { chromium } = require('playwright');
    const b = await chromium.launch();
    const f = await fotoEntregaDemo(b);
    await b.close();
    console.log(f, fs.statSync(f).size + ' bytes');
  })();
}
