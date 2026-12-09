#!/usr/bin/env node
/**
 * Genera los íconos de la app (PWA) y la imagen para compartir desde el logo
 * de Rico y Más (tools/marca/logo-512.png: el logo entero, recortado en círculo
 * con transparencia y sin tocar el dibujo). Fuera del recorte va un campo
 * blanco limpio, como pide el manual sobre fondos de color.
 *
 *   node tools/iconos.js
 *
 * Escribe en assets/img/app:
 *   icono-16.png, icono-32.png      favicon (el disco solo, sin campo)
 *   icono-180.png                   apple-touch-icon (iOS redondea las esquinas)
 *   icono-192.png, icono-512.png    manifest, propósito «any»
 *   icono-mascara-512.png           manifest, propósito «maskable» (fondo entero,
 *                                   el logo dentro de la zona segura del 80 %)
 *   compartir.png                   1200×630, vista previa al compartir (Open Graph)
 * Usa las fuentes del repositorio (sin red).
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const DESTINO = path.join(RAIZ, 'assets', 'img', 'app');
const ROJO = '#b10b16';
const MARFIL = '#f8f2db';
const datos = (f, tipo) => 'data:' + tipo + ';base64,' + fs.readFileSync(path.join(RAIZ, f)).toString('base64');
const LOGO = datos('tools/marca/logo-512.png', 'image/png');

const ESTILO = `
@font-face{font-family:'Open Sans';font-weight:400 700;src:url('${datos('assets/fuentes/opensans.woff2', 'font/woff2')}') format('woff2');}
@font-face{font-family:'Open Sans Condensed';font-style:italic;font-weight:700 900;src:url('${datos('assets/fuentes/opensans-condensada-italica.woff2', 'font/woff2')}') format('woff2');}
html,body{margin:0;padding:0;background:transparent}
`;

/* el logo con su área libre (D/8) dentro del campo */
function icono(tam, opciones) {
  const radio = opciones.redondo ? Math.round(tam * 0.22) : 0;
  const logo = Math.round(tam * (opciones.escala || 0.8));
  const fondo = opciones.fondo || '#ffffff';
  return `<!DOCTYPE html><html><head><style>${ESTILO}
    .caja{width:${tam}px;height:${tam}px;border-radius:${radio}px;background:${fondo};display:flex;align-items:center;justify-content:center}
    img{width:${logo}px;height:${logo}px;display:block}</style></head>
    <body><div class="caja"><img src="${LOGO}" alt=""/></div></body></html>`;
}

const COMPARTIR = `<!DOCTYPE html><html><head><style>${ESTILO}
  .lienzo{width:1200px;height:630px;box-sizing:border-box;padding:64px 76px;background:${ROJO};color:#fff;
    font-family:'Open Sans',sans-serif;display:flex;align-items:center;gap:64px}
  .campo{flex:none;width:360px;height:360px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center}
  .campo img{width:316px;height:316px;display:block}
  .eyebrow{margin:0 0 10px;font-size:26px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${MARFIL}}
  h1{margin:0;font-family:'Open Sans Condensed','Open Sans',sans-serif;font-style:italic;font-weight:800;font-size:92px;line-height:.98}
  .lema{margin:22px 0 0;font-size:32px;font-weight:600;color:${MARFIL}}
  </style></head><body><div class="lienzo">
  <div class="campo"><img src="${LOGO}" alt=""/></div>
  <div><p class="eyebrow">Tu mercado, más cerca</p><h1>Sabor que une a la familia.</h1>
    <p class="lema">Compra desde fuera y entregamos a tu familia en Cuba.</p></div>
  </div></body></html>`;

(async () => {
  fs.mkdirSync(DESTINO, { recursive: true });
  const navegador = await chromium.launch();
  const ctx = await navegador.newContext({ deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  async function foto(htmlTexto, ancho, alto, archivo, transparente) {
    await p.setViewportSize({ width: ancho, height: alto });
    await p.setContent(htmlTexto);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(50);
    await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    const ancla = await p.$('.caja, .lienzo');
    await ancla.screenshot({ path: path.join(DESTINO, archivo), omitBackground: !!transparente });
    process.stdout.write('· ' + archivo + '\n');
  }
  for (const [tam, archivo] of [[16, 'icono-16.png'], [32, 'icono-32.png'], [192, 'icono-192.png'], [512, 'icono-512.png']]) {
    /* en el favicon no cabe el campo: el disco solo, a todo el tamaño */
    await foto(icono(tam, tam <= 32 ? { escala: 1, fondo: 'transparent' } : { redondo: true, escala: 0.8 }), tam, tam, archivo, true);
  }
  await foto(icono(180, { redondo: false, escala: 0.8 }), 180, 180, 'icono-180.png', false);
  await foto(icono(512, { redondo: false, escala: 0.7 }), 512, 512, 'icono-mascara-512.png', false);
  await foto(COMPARTIR, 1200, 630, 'compartir.png', false);
  await navegador.close();
  console.log('Íconos en ' + path.relative(RAIZ, DESTINO));
})().catch((e) => { console.error(e); process.exit(1); });
