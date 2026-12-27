// Writes src/art/*.svg and grain.png from draw.js. Needs Playwright (not a dependency of the app).
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), out = path.join(__dirname, '../../src/art');
  await p.setContent('<body></body>');
  await p.addScriptTag({ path: path.join(__dirname, 'draw.js') });
  const files = await p.evaluate(() => window.files);
  for (const k in files) fs.writeFileSync(path.join(out, k + '.svg'), files[k] + '\n');
  fs.writeFileSync(path.join(out, 'grain.png'), Buffer.from((await p.evaluate(() => window.grain())).split(',')[1], 'base64'));
  await b.close();
})();
