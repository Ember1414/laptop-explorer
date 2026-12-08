/* 显示巡检:桌面 + 手机两套视口,逐节点截图,供人工检查遮挡/穿模/材质/裁切 */
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8201/index.html';
(async () => {
  const b = await chromium.launch({ headless: true });
  async function run(vp, prefix, nodes) {
    const p = await b.newPage({ viewport: vp, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => console.log(prefix, 'PAGEERR', e.message));
    await p.goto(URL, { waitUntil: 'load' });
    await p.waitForTimeout(4200);
    for (const id of nodes) {
      await p.evaluate((nid) => window.LX.navigateTo(nid), id);
      await p.waitForTimeout(2800);
      await p.screenshot({ path: `docs/round3/qa/shots/audit-${prefix}-${id}.png` });
    }
    const errs = await p.evaluate(() => (window.__errs || []).slice(0, 6));
    console.log(prefix, 'errs=' + JSON.stringify(errs));
    await p.close();
  }
  await run({ width: 1440, height: 900 }, 'd', ['laptop', 'interior', 'motherboard', 'keyboard', 'screen', 'touchpad', 'cpu', 'battery']);
  await run({ width: 390, height: 844 }, 'm', ['laptop', 'interior', 'keyboard', 'screen']);
  await b.close();
})();
