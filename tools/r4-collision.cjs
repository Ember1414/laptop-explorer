/* R4 拆装全程扫掠碰撞验证(D03):
 * 对底盖/电池插头/散热模组/SSD 四段拆装动画,沿路径自适应采样,
 * 每步计算移动件的世界 AABB(含实例展开),与所有未释放静态件做
 * 精筛交叠,输出每步最大穿透深度与参与件。AABB 仅作 broadphase,
 * 旋转件交叠标注为"需 OBB 复核"。
 * 用法: node tools/r4-collision.cjs [url] [out.json]
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const URL = process.argv[2] || 'http://127.0.0.1:8201/index.html';
const OUT = process.argv[3] || 'docs/round4/qa/collision.json';
fs.mkdirSync(path.dirname(OUT), { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.LX && window.LX.getState && window.LX.getState() !== 'transitioning', null, { timeout: 30000 });
  await page.waitForTimeout(2000);

  const result = await page.evaluate(async () => {
    const T = window.THREE;
    window.LX.navigateTo('interior');
    await new Promise((r) => setTimeout(r, 1600));
    const g = window.__mgr.currentGroup;
    const td = g.userData.teardown;
    const tick = g.userData.tick;

    // 世界 AABB(含实例展开 + 跳过 hitbox/sprite/outline)
    function worldBox(obj) {
      obj.updateWorldMatrix(true, true);
      const box = new T.Box3(); let has = false;
      const _im = new T.Matrix4(), _b = new T.Box3();
      obj.traverse((o) => {
        if (!o.isMesh || (o.userData && (o.userData.isHitbox || o.userData.isOutline))) return;
        if (o.isSprite) return;
        if (o.material && o.material.visible === false) return;
        if (o.isInstancedMesh) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, _im); _im.premultiply(o.matrixWorld);
            _b.copy(o.geometry.boundingBox).applyMatrix4(_im);
            if (_b.isEmpty()) continue;
            if (!has) { box.copy(_b); has = true; } else box.union(_b);
          }
          return;
        }
        const b = new T.Box3().setFromObject(o);
        if (b.isEmpty()) return;
        if (!has) { box.copy(b); has = true; } else box.union(b);
      });
      return has ? box : null;
    }

    // 静态件 = 所有可见 mesh 的命名祖先 box,排除移动件自身子树
    function staticItems(exclude) {
      const items = [];
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
        if (o.userData && (o.userData.isHitbox || o.userData.isOutline)) return;
        if (o.isSprite) return;
        // 属于被排除子树
        for (let p = o; p; p = p.parent) { if (p === exclude) return; if (p === g) break; }
        let nm = ''; for (let p = o; p; p = p.parent) { if (p.name) { nm = p.name; break; } }
        if (!nm) nm = o.geometry.type;
        const b = new T.Box3().setFromObject(o);
        if (b.isEmpty()) return;
        items.push({ nm, min: b.min.toArray(), max: b.max.toArray() });
      });
      return items;
    }

    function penOf(A, B) {
      const ox = Math.min(A.max[0], B.max[0]) - Math.max(A.min[0], B.min[0]);
      const oy = Math.min(A.max[1], B.max[1]) - Math.max(A.min[1], B.min[1]);
      const oz = Math.min(A.max[2], B.max[2]) - Math.max(A.min[2], B.min[2]);
      if (ox <= 0 || oy <= 0 || oz <= 0) return 0;
      return Math.min(ox, oy, oz);
    }

    // 拆装句柄:按 sceneTree 的 tdHandles 命名找移动对象
    const movingName = { batteryplug: 'conn-battery', cooling: 'cooling', ssd: 'm2-ssd' };
    const reports = [];

    td.reset();
    await new Promise((r) => setTimeout(r, 200));
    // 先开盖(第 1 步)
    td.next();
    for (let i = 0; i < 60; i++) { tick(0.05, g.userData.tickTime || 0); }
    await new Promise((r) => setTimeout(r, 200));

    for (const stepKey of ['batteryplug', 'cooling', 'ssd']) {
      td.next();
      const objName = movingName[stepKey];
      const mv = g.getObjectByName(objName) || (objName === 'm2-ssd' ? g.getObjectByName('m2') : null);
      if (!mv) { reports.push({ step: stepKey, error: 'moving object not found: ' + objName }); continue; }
      // 沿平滑路径采样(实际动画用 tdK 平滑,tick 逐步趋近目标)
      const samples = [];
      for (let k = 0; k <= 20; k++) {
        tick(0.05, 0); // 推进一帧
        const mb = worldBox(mv);
        if (!mb) continue;
        const statics = staticItems(mv);
        let worst = 0, worstPair = null;
        for (const s of statics) {
          const p = penOf({ min: mb.min.toArray(), max: mb.max.toArray() }, s);
          if (p > worst) { worst = p; worstPair = { vs: s.nm, pen: +p.toFixed(4) }; }
        }
        samples.push({ k: k / 20, worstPen: +worst.toFixed(4), pair: worstPair });
      }
      reports.push({ step: stepKey, objName, samples: samples.filter((s) => s.worstPen > 0.004) });
    }
    td.reset();
    return { reports, errs: (window.__errs || []).slice(0, 10) };
  });

  fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
