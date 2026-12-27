// Makes the app icons (from public/icons/icon.svg) and the picture that links to the site show.
// Needs the dev server: npx vite --port 5199, then: node scripts/art/share.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const pub = path.join(__dirname, '../../public');

(async () => {
  const b = await chromium.launch();
  const svg = fs.readFileSync(path.join(pub, 'icons/icon.svg'), 'utf8');
  for (const [name, size, inset] of [['favicon-64', 64, 0], ['icon-192', 192, 0], ['icon-512', 512, 0], ['apple-touch-icon', 180, 0.04], ['maskable-512', 512, 0.12]]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    // Inset icons are cut to shape by the phone: their ground must fill the square.
    await p.setContent(`<body style="margin:0;background:${inset ? '#2c6e4c' : 'transparent'}"><div style="position:absolute;inset:${inset * 100}%">${svg}</div>`);
    await p.screenshot({ path: path.join(pub, `icons/${name}.png`), omitBackground: !inset });
    await p.close();
  }
  // The small sign beside a notification: phones show only its shape, in white.
  const crown = fs.readFileSync(path.join(pub, 'pieces/vn/L.png')).toString('base64');
  const g = await b.newPage({ viewport: { width: 96, height: 96 } });
  await g.setContent(`<body style="margin:0"><div style="width:96px;height:96px;background:#fff;-webkit-mask:url(data:image/png;base64,${crown}) center/92px no-repeat"></div>`);
  await g.screenshot({ path: path.join(pub, 'icons/badge-96.png'), omitBackground: true });
  await g.close();

  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.addInitScript(() => { localStorage.setItem('cota.lang', '"vi"'); localStorage.setItem('cota.tutorialSeen', '1'); });
  await p.goto('http://localhost:5199/');
  await p.getByRole('button', { name: /Hai người/ }).first().click();
  await p.getByRole('button', { name: 'Vào trận' }).click();
  for (let i = 0; i < 2; i++) await p.getByRole('button', { name: 'Ngẫu nhiên' }).click();
  await p.addStyleTag({ content: `
    .game-head, .dais, .panel { display: none !important; }
    .game-body.game-body { display: flex !important; justify-content: flex-end; padding: 20px 34px 0 0 !important; }
    .game-body .board { width: 512px !important; }
    .land img { display: block !important; }
    .country.bottom .scenery { visibility: visible !important; }
    .scenery { height: 84px !important; left: 40px !important; transform: none !important; }
    .country.bottom .scenery { left: auto !important; right: 700px; top: auto !important; bottom: -2px; }
    .country.top .scenery { visibility: hidden !important; }
    .river img { left: 330px !important; } .river img:last-child { left: 480px !important; }
    .sh { position: absolute; left: 60px; z-index: 5; color: #f6ecd4; font: 800 170px/1 Phudu; text-shadow: 6px 6px 0 #1d1610; }
    .sh small { display: block; font: 500 34px/1.25 Phudu; text-shadow: none; } .sh small.g { color: #f0b52e; }` });
  await p.evaluate(() => {
    document.querySelector('.game').insertAdjacentHTML('beforeend',
      '<div class="sh" style="top:40px">CỜ TA<small class="g">Trịnh – Nguyễn phân tranh</small></div><div class="sh" style="top:372px"><small>Cờ chiến thuật Việt Nam</small><small>Chơi với bạn bè hoặc với máy</small><small class="g">Chơi ngay, miễn phí</small></div>');
  });
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(pub, 'share.jpg'), type: 'jpeg', quality: 86 });
  await b.close();
})();
