/* R4 新部件验收探针:检查 16 个新 partId 的标记可寻址 + 详情视图构建成功 + 截图。 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const URL = process.argv[2] || 'http://127.0.0.1:8201/index.html';
const OUT = process.argv[3] || 'docs/round4/qa/newparts';
fs.mkdirSync(OUT, { recursive: true });

const IDS = ['port-tb4-l1', 'port-tb4-l2', 'port-hdmi', 'port-usba-l', 'port-usba-r', 'port-jack', 'port-kensington',
  'fan-rotor-l', 'fan-rotor-r', 'fin-stack', 'heatpipe', 'cable-wlan-main', 'cable-wlan-aux', 'cable-edp', 'conn-battery', 'cable-speaker'];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('pageerror', (e) => logs.push('pageerror:' + e.message));
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.LX && window.LX.getState && window.LX.getState() !== 'transitioning', null, { timeout: 30000 });
  await page.waitForTimeout(2500);

  const out = { ids: IDS, markers: {}, details: [], errs: [] };

  // 1) 进入 interior,检查 16 个标记是否可寻址
  out.markers = await page.evaluate(async (ids) => {
    window.LX.navigateTo('interior');
    await new Promise((r) => setTimeout(r, 1600));
    const g = window.__mgr.currentGroup;
    const res = {};
    for (const id of ids) {
      const o = g.getObjectByName(id);
      if (!o) { res[id] = 'MISSING'; continue; }
      o.updateWorldMatrix(true, true);
      const b = new (window.THREE.Box3)().setFromObject(o);
      res[id] = { found: true, size: b.isEmpty() ? null : b.getSize(new (window.THREE.Vector3)()).toArray().map((v) => +v.toFixed(3)) };
    }
    return res;
  }, IDS);

  // 2) 逐个构建详情视图,统计网格数 + 是否有 diagram 图
  for (const id of IDS) {
    const d = await page.evaluate(async (id) => {
      const before = (window.__errs || []).length;
      window.LX.navigateTo(id);
      await new Promise((r) => setTimeout(r, 700));
      const g = window.__mgr.currentGroup;
      let meshes = 0, inst = 0, hasDiagram = false;
      g.traverse((o) => {
        if (o.isInstancedMesh) inst++;
        else if (o.isMesh) { meshes++; if (o.material && o.material.map && o.material.map.image && o.material.map.image.width > 200) hasDiagram = true; }
      });
      return { id, stack: window.__mgr.stack.map((n) => n.id).join('>'), meshes, inst, hasDiagram, errs: (window.__errs || []).slice(before) };
    }, id);
    out.details.push(d);
    if (d.errs.length) logs.push(id + ':' + d.errs.join(';'));
  }

  // 3) 截几个代表详情
  for (const id of ['port-tb4-l1', 'fan-rotor-l', 'heatpipe', 'cable-edp', 'conn-battery']) {
    await page.evaluate((id) => { window.LX.navigateTo(id); return new Promise((r) => setTimeout(r, 900)); }, id);
    await page.screenshot({ path: path.join(OUT, id + '.png') });
  }

  out.errs = await page.evaluate(() => (window.__errs || []).slice(0, 20));
  fs.writeFileSync(path.join(OUT, 'newparts.json'), JSON.stringify(out, null, 2));
  const missing = IDS.filter((id) => out.markers[id] === 'MISSING');
  const buildFail = out.details.filter((d) => d.errs.length);
  console.log(JSON.stringify({ total: IDS.length, missingMarkers: missing, buildFail: buildFail.map((d) => d.id), hasDiagramMissing: out.details.filter((d) => !d.hasDiagram).map((d) => d.id) }, null, 2));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
