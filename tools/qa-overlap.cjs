/* 穿模扫描:在同一节点内找出"AABB 相互插入超过阈值"的可见网格对。
 * 只做粗筛(轴对齐),报告穿透深度最大的若干对,便于人工复核。
 * 用法: node tools/qa-overlap.cjs "http://127.0.0.1:8201" interior motherboard laptop
 */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const base = process.argv[2] || 'http://127.0.0.1:8201';
  const nodes = process.argv.slice(3);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const out = [];
  for (const id of nodes) {
    await page.goto(`${base}/index.html?n=${id}`, { waitUntil: 'load', timeout: 45000 });
    await page.waitForFunction(() => window.__mgr && window.LX && LX.renderer, null, { timeout: 45000 });
    await page.waitForTimeout(2600);
    const res = await page.evaluate(() => {
      const T = window.THREE;
      const g = window.__mgr.currentGroup;
      const items = [];
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
        if (o.userData.isHitbox || o.userData.isOutline) return;
        if (o.material && (o.material.visible === false || o.material.opacity < 0.2)) return;
        if (o.isSprite) return;
        const b = new T.Box3().setFromObject(o);
        if (b.isEmpty()) return;
        // 就近的**命名祖先**才是可读标识(cpu/vrm/memory/m2...)
        let nm = '';
        for (let p = o; p; p = p.parent) {
          if (p.name) { nm = p.name; break; }
        }
        if (!nm) nm = o.geometry ? o.geometry.type : 'mesh';
        const s = b.getSize(new T.Vector3());
        if (s.x * s.y * s.z < 1e-9) return;
        items.push({ nm, b: { min: b.min.toArray(), max: b.max.toArray() }, s: [s.x, s.y, s.z] });
      });
      const pairs = [];
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const A = items[i], B = items[j];
          const ox = Math.min(A.b.max[0], B.b.max[0]) - Math.max(A.b.min[0], B.b.min[0]);
          const oy = Math.min(A.b.max[1], B.b.max[1]) - Math.max(A.b.min[1], B.b.min[1]);
          const oz = Math.min(A.b.max[2], B.b.max[2]) - Math.max(A.b.min[2], B.b.min[2]);
          if (ox <= 0 || oy <= 0 || oz <= 0) continue;
          const pen = Math.min(ox, oy, oz);
          if (pen < 0.006) continue;                       // 0.6mm 以下 = 焊点/贴合,忽略
          const vol = ox * oy * oz;
          if (vol < 1e-7) continue;
          pairs.push({ a: A.nm, b: B.nm, pen: +pen.toFixed(4), vol: +vol.toFixed(6) });
        }
      }
      pairs.sort((p, q) => q.pen - p.pen);
      return { total: items.length, pairs: pairs.slice(0, 12) };
    });
    out.push({ id, ...res });
  }
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
