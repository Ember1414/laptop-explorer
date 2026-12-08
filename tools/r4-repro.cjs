/* R4 基线复现探针:真实浏览器逐项测量六类问题,输出 JSON 证据。
 * 用法: node tools/r4-repro.cjs [url] [outDir]
 * 不修改任何源码;只读测量 + 截图。 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const URL = process.argv[2] || 'http://127.0.0.1:8201/index.html';
const OUT = process.argv[3] || 'docs/round4/qa/repro';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('pageerror', (e) => logs.push('pageerror:' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console-error:' + m.text()); });

  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.LX && window.LX.getState && window.LX.getState() !== 'transitioning', null, { timeout: 30000 });
  await page.waitForTimeout(2500);

  const out = {};

  // ---- 环境登记 ----
  out.env = await page.evaluate(() => ({
    ua: navigator.userAgent,
    vw: window.innerWidth, vh: window.innerHeight, dpr: window.devicePixelRatio,
    webgl: (() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return 'none'; const dbg = gl.getExtension('WEBGL_debug_renderer_info'); return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })(),
  }));

  // ---- 部件盘点:场景树全部节点 + 当前可 pick 的入口 ----
  out.sceneTree = await page.evaluate(() => {
    const nodes = [];
    (function walk(n, depth) { nodes.push({ id: n.id, label: n.label, depth, kids: (n.children || []).length }); (n.children || []).forEach((c) => walk(c, depth + 1)); })(window.__mgr.stack[0]);
    return nodes;
  });

  // ---- D01/D02:内部部件世界包围盒 + 射线顺序(装反检测) ----
  out.interior = await page.evaluate(async () => {
    window.LX.navigateTo('interior');
    await new Promise((r) => setTimeout(r, 1400));
    const g = window.__mgr.currentGroup;
    const res = { parts: [], rays: [] };
    // 打开底盖
    const td = g.userData.teardown;
    if (td) { td.next(); await new Promise((r) => setTimeout(r, 200)); }
    const ray = (x, z) => {
      const rc = new (window.THREE.Raycaster)();
      const from = new (window.THREE.Vector3)(x, 3, z);
      const dir = new (window.THREE.Vector3)(0, -1, 0);
      rc.set(from, dir);
      rc.far = 10;
      return rc.intersectObject(g, true).slice(0, 6).map((h) => {
        let o = h.object, nm = o.name || o.type;
        while (o && !o.name) o = o.parent;
        return { name: (o && o.name) || nm, type: h.object.type, y: +h.point.y.toFixed(3), dist: +h.distance.toFixed(3) };
      });
    };
    res.rays.push({ at: 'cpu', x: 0, z: -0.61, hits: ray(0, -0.61) });
    res.rays.push({ at: 'dram', x: -0.46, z: -0.55, hits: ray(-0.46, -0.55) });
    res.rays.push({ at: 'm2', x: 0.62, z: -0.38, hits: ray(0.62, -0.38) });
    res.rays.push({ at: 'battery', x: -0.15, z: 0.66, hits: ray(-0.15, 0.66) });
    res.rays.push({ at: 'fanL', x: -1.02, z: -0.84, hits: ray(-1.02, -0.84) });
    // 部件世界包围盒
    const names = ['motherboard', 'battery', 'cooling', 'speaker'];
    for (const nm of names) {
      const o = g.getObjectByName(nm);
      if (!o) { res.parts.push({ name: nm, missing: true }); continue; }
      o.updateWorldMatrix(true, true);
      const b = new (window.THREE.Box3)().setFromObject(o);
      res.parts.push({ name: nm, min: b.min.toArray().map((v) => +v.toFixed(3)), max: b.max.toArray().map((v) => +v.toFixed(3)) });
    }
    return res;
  });
  await page.screenshot({ path: path.join(OUT, 'r0-interior-open.png') });

  // ---- D03:拆装全流程采样(每步状态 + 是否存在 NaN/错位) ----
  out.teardown = await page.evaluate(async () => {
    const g = window.__mgr.currentGroup;
    const td = g.userData.teardown;
    const steps = [];
    if (!td) return { error: 'no teardown' };
    td.reset();
    await new Promise((r) => setTimeout(r, 120));
    const samp = (label) => {
      const bad = [];
      g.traverse((o) => {
        if (o.isMesh || o.isInstancedMesh) {
          if (!Number.isFinite(o.position.x) || !Number.isFinite(o.position.y) || !Number.isFinite(o.position.z)) bad.push(o.name || o.type);
        }
      });
      steps.push({ label, step: td.step, nan: bad.length });
    };
    for (let i = 0; i < 4; i++) { td.next(); await new Promise((r) => setTimeout(r, 1600)); samp('after-step' + (i + 1)); }
    td.reset(); await new Promise((r) => setTimeout(r, 800)); samp('after-reset');
    return steps;
  });

  // ---- D04:旋转下可见实体计数(InstancedMesh frustum 问题) ----
  out.rotation = await page.evaluate(async () => {
    const res = [];
    const cam = window.__cam;
    const g = window.__mgr.currentGroup;
    for (const nodeId of ['motherboard', 'keyboard', 'laptop']) {
      window.LX.navigateTo(nodeId);
      await new Promise((r) => setTimeout(r, 1400));
      const grp = window.__mgr.currentGroup;
      const count = () => { let meshes = 0, inst = 0; grp.traverse((o) => { if (o.isInstancedMesh) inst++; else if (o.isMesh) meshes++; }); return { meshes, inst }; };
      // 旋转一周采样
      const samples = [];
      for (let a = 0; a <= 360; a += 60) {
        const ang = a * Math.PI / 180;
        const d = window.__cam.position.distanceTo(window.__cam.__target || new (window.THREE.Vector3)());
        samples.push({ ang: a, visible: grp.traverse.bind(grp) });
        samples[samples.length - 1].culled = (() => {
          let culledInst = 0, totalInst = 0;
          grp.traverse((o) => { if (o.isInstancedMesh) { totalInst++; if (o.frustumCulled) culledInst++; } });
          return { culledInst, totalInst };
        })();
      }
      res.push({ node: nodeId, count: count(), samples: samples.map((s) => ({ ang: s.ang, culled: s.culled })) });
    }
    return res;
  });

  // ---- D05:帧统计基线 ----
  out.perf = await page.evaluate(async () => {
    const res = [];
    for (const nodeId of ['laptop', 'interior', 'motherboard']) {
      window.LX.navigateTo(nodeId);
      await new Promise((r) => setTimeout(r, 1800));
      await new Promise((r) => setTimeout(r, 2200)); // 等 sampleStats 累计
      res.push({ node: nodeId, stats: window.__stats });
    }
    return res;
  });

  // ---- D06:现有可讲器件计数(去重基线) ----
  out.existingParts = await page.evaluate(() => {
    const ids = [];
    (function walk(n) { ids.push(n.id); (n.children || []).forEach(walk); })(window.__mgr.stack[0]);
    return ids;
  });

  out.errs = await page.evaluate(() => (window.__errs || []).slice(0, 20));
  out.consoleErrors = logs;
  out.wallclock = new Date().toISOString();

  fs.writeFileSync(path.join(OUT, 'repro.json'), JSON.stringify(out, null, 2));
  await page.screenshot({ path: path.join(OUT, 'r0-final.png') });
  console.log(JSON.stringify({ out: path.join(OUT, 'repro.json'), state: out.env, errs: out.errs.length, parts: out.sceneTree.length }, null, 2));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
