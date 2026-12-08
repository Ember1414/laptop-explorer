/* R4 性能基线 + 布局/DPR 抽查(合并跑一次)。
 * 输出:各节点 draw calls/triangles/batchStats + 窄屏/DPR2 构图自检。 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:8201/index.html';
const OUT = process.argv[3] || 'docs/round4/qa/perf-layout.json';
fs.mkdirSync(path.dirname(OUT), { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const out = {};

  // --- 桌面 1440×900 DPR1:性能基线 ---
  let page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('pageerror', (e) => logs.push(e.message));
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.LX && window.LX.getState && window.LX.getState() !== 'transitioning', null, { timeout: 30000 });
  await page.waitForTimeout(2500);

  out.perf = await page.evaluate(async () => {
    const res = [];
    for (const id of ['laptop', 'interior', 'motherboard']) {
      window.LX.navigateTo(id);
      await new Promise((r) => setTimeout(r, 1400));
      await new Promise((r) => setTimeout(r, 2400)); // sampleStats 累计
      const r = window.LX.renderer;
      const info = r.info.render;
      let meshes = 0, inst = 0, tris = 0;
      window.__mgr.currentGroup.traverse((o) => {
        if (o.isInstancedMesh) { inst++; tris += o.count * (o.geometry.index ? o.geometry.index.count / 3 : 0) || 0; }
        else if (o.isMesh) { meshes++; tris += o.geometry.index ? o.geometry.index.count / 3 : 0; }
      });
      res.push({ id, calls: info.calls, triRendered: info.triangles, meshes, inst, batch: window.LX.instanced.lastBatchStats || null, stats: window.__stats });
    }
    return res;
  });

  // --- 窄屏 390×844 + DPR2 ---
  const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const l2 = [];
  p2.on('pageerror', (e) => l2.push(e.message));
  await p2.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p2.waitForFunction(() => window.LX && window.LX.getState && window.LX.getState() !== 'transitioning', null, { timeout: 30000 });
  await p2.waitForTimeout(2500);
  out.narrow = await p2.evaluate(async () => {
    const res = { node: 'laptop', ndc: null, errs: (window.__errs || []).length };
    // 主包围盒投影到 NDC,自检是否在画面内
    const g = window.__mgr.currentGroup;
    g.updateMatrixWorld(true);
    const b = new (window.THREE.Box3)();
    let has = false;
    g.traverse((o) => { if (o.isMesh && !(o.userData && o.userData.isHitbox)) { const bb = new (window.THREE.Box3)().setFromObject(o); if (!bb.isEmpty()) { if (!has) { b.copy(bb); has = true; } else b.union(bb); } } });
    let minX = 9, maxX = -9, minY = 9, maxY = -9;
    const bc = b.getCenter(new (window.THREE.Vector3)());
    const sz = b.getSize(new (window.THREE.Vector3)());
    for (let i = 0; i < 8; i++) {
      const v = new (window.THREE.Vector3)((i & 1 ? 0.5 : -0.5) * sz.x, (i & 2 ? 0.5 : -0.5) * sz.y, (i & 4 ? 0.5 : -0.5) * sz.z).add(bc).project(window.__cam);
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    }
    res.ndc = { x: [+minX.toFixed(2), +maxX.toFixed(2)], y: [+minY.toFixed(2), +maxY.toFixed(2)] };
    res.diag = window.LX.quality.diag();
    return res;
  });
  await p2.screenshot({ path: 'docs/round4/qa/narrow-dpr2.png' });

  out.pageErrors = logs.concat(l2);
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
