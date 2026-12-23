/* Draws the PNG icons for home screens from icon.svg. node tools/icons.mjs */
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), root = new URL('../', import.meta.url), svg = fs.readFileSync(new URL('icon.svg', root), 'utf8'), browser = await chromium.launch();
for (const [name, size, room, back] of [['192', 192, 1, ''], ['512', 512, 1, ''], ['512-full', 512, 0.6, '#e8ebee'], ['180', 180, 0.74, '#e8ebee']]) { // the last two get cut to a shape by the phone
  const page = await browser.newPage({ viewport: { width: size, height: size } }); await page.setContent(`<style>body{margin:0;display:grid;place-items:center;height:100vh;${back ? `background:${back}` : ''}}svg{width:${room * 100}%;height:${room * 100}%}</style>${svg}`); await page.screenshot({ path: new URL(`icons/${name}.png`, root).pathname, omitBackground: !back }); await page.close();
}
await browser.close();
