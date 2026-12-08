/* 浏览器截图/交互回归脚本（第三轮验收用）
 * 用法: node tools/capture.cjs <url> <out.png> [waitMs] [actions.json]
 * 需要: NODE_PATH 指向全局 node_modules（playwright 已安装）
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const url = process.argv[2];
  const out = process.argv[3];
  const waitMs = parseInt(process.argv[4] || '4200', 10);
  const actionsFile = process.argv[5];
  const actions = actionsFile ? JSON.parse(fs.readFileSync(actionsFile, 'utf8')) : [];

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ':' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror:' + e.message));
  const exportDir = process.env.EXPORT_DIR;
  if (exportDir) {
    fs.mkdirSync(exportDir, { recursive: true });
    page.on('download', async (d) => {
      const p = path.join(exportDir, d.suggestedFilename());
      await d.saveAs(p);
      logs.push('note:download:' + p);
    });
  }
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.LX && window.LX.getState && window.LX.getState() !== 'transitioning', null, { timeout: 30000 });
  await page.waitForTimeout(waitMs);

  for (const a of actions) {
    if (a.type === 'click') await page.mouse.click(a.x, a.y);
    else if (a.type === 'clickSel') {
      // 直接派发指针事件命中该控件(Playwright 的 click 会等待"导航结束后"卡住)
      const box = await page.locator(a.sel).first().boundingBox();
      if (!box) { logs.push('note:clickSel-missing:' + a.sel); continue; }
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.up();
      logs.push('note:clickSel:' + a.sel + '@' + Math.round(box.x) + ',' + Math.round(box.y));
      await page.waitForTimeout(a.after || 500);
    }
    else if (a.type === 'clickText') {
      // 按可见文字点真实控件(部件列表行的"进入"按钮等)
      const loc = page.locator(a.sel || '.part-row', { hasText: a.text }).locator(a.inner || '.part-go').first();
      const bb = await loc.boundingBox();
      if (!bb) throw new Error('FAIL clickText ' + a.text);
      await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.mouse.down();
      await page.mouse.up();
      logs.push('note:clickText:' + a.text + '@' + Math.round(bb.x + bb.width / 2) + ',' + Math.round(bb.y + bb.height / 2));
      await page.waitForTimeout(a.after || 1200);
    }
    else if (a.type === 'waitFor') {
      // expr 是表达式字符串(JSON 里放不了函数);写成 "window.__pc().mode===true" 这种
      await page.waitForFunction(a.expr, null, { timeout: a.timeout || 25000, polling: 200 });
      logs.push('note:waitFor-ok:' + a.expr);
    }
    else if (a.type === 'type') {
      await page.keyboard.type(a.text, { delay: a.delay || 10 });
      await page.waitForTimeout(a.after || 300);
    }
    else if (a.type === 'move') await page.mouse.move(a.x, a.y);
    else if (a.type === 'down') await page.mouse.down();
    else if (a.type === 'up') await page.mouse.up();
    else if (a.type === 'drag') {
      await page.mouse.move(a.x0, a.y0);
      await page.mouse.down();
      await page.mouse.move(a.x1, a.y1, { steps: a.steps || 12 });
      await page.mouse.up();
    } else if (a.type === 'clickNode') {
      const pos = await page.evaluate((name) => {
        const g = window.__mgr.currentGroup.getObjectByName(name);
        if (!g) return null;
        const box = new (window.THREE.Box3)().setFromObject(g);
        const c = box.getCenter(new (window.THREE.Vector3)());
        c.project(window.__cam);
        return [(c.x * 0.5 + 0.5) * window.innerWidth, (-c.y * 0.5 + 0.5) * window.innerHeight];
      }, a.name);
      if (!pos) { logs.push('note:clickNode-missing:' + a.name); continue; }
      await page.mouse.move(pos[0], pos[1]);
      await page.waitForTimeout(220);
      await page.mouse.click(pos[0], pos[1]);
      logs.push('note:clickNode:' + a.name + '@' + pos.map((n) => Math.round(n)).join(','));
      await page.waitForTimeout(a.after || 500);
    } else if (a.type === 'clickScreen') {
      const pos = await page.evaluate(([u, v]) => {
        const s = window.__mgr.currentGroup.getObjectByName('screen');
        if (!s) return null;
        const mesh = s.children[0];
        const S = window.LX.profile.screen;
        const p = new (window.THREE.Vector3)((u / 1024 - 0.5) * S.W, (0.5 - v / 640) * S.H, 0.001);
        mesh.localToWorld(p);
        p.project(window.__cam);
        return [(p.x * 0.5 + 0.5) * window.innerWidth, (-p.y * 0.5 + 0.5) * window.innerHeight];
      }, [a.u, a.v]);
      if (!pos) { logs.push('note:clickScreen-missing'); continue; }
      await page.mouse.move(pos[0], pos[1]);
      await page.waitForTimeout(200);
      await page.mouse.click(pos[0], pos[1]);
      logs.push('note:clickScreen:' + a.u + ',' + a.v + '@' + pos.map((n) => Math.round(n)).join(','));
      await page.waitForTimeout(a.after || 500);
    } else if (a.type === 'key') await page.keyboard.press(a.key);
    else if (a.type === 'type') await page.keyboard.type(a.text);
    else if (a.type === 'wait') await page.waitForTimeout(a.ms);
    else if (a.type === 'waitFn') await page.waitForFunction(a.fn, null, { timeout: a.timeout || 20000 });
    else if (a.type === 'shot') await page.screenshot({ path: a.path, fullPage: false });
    else if (a.type === 'walk') {
      // 逐个节点构建并记录错误/网格数(等同用户逐页浏览,但不含真实点击)
      const res = await page.evaluate(async (ids) => {
        const out = [];
        for (const id of ids) {
          const before = (window.__errs || []).length;
          const t0 = performance.now();
          window.LX.navigateTo(id);
          await new Promise((r) => setTimeout(r, 260));
          let meshes = 0;
          const g = window.__mgr.currentGroup;
          if (g) g.traverse((o) => { if (o.isMesh || o.isInstancedMesh) meshes++; });
          out.push({
            id,
            stack: window.__mgr.stack.map((n) => n.id).join('>'),
            meshes,
            ms: Math.round(performance.now() - t0),
            errs: (window.__errs || []).slice(before),
          });
        }
        return out;
      }, a.ids);
      logs.push('walk:' + JSON.stringify(res));
    }
    else if (a.type === 'eval') logs.push('eval:' + JSON.stringify(await page.evaluate('(' + a.fn + ')()')));
    else if (a.type === 'log') logs.push('note:' + a.text);
  }

  const state = await page.evaluate(() => ({
    state: window.LX.getState(),
    errs: (window.__errs || []).slice(0, 12),
    node: window.LX && window.LX.currentNodeId ? window.LX.currentNodeId() : null,
  }));
  if (out && out !== '-') { fs.mkdirSync(path.dirname(out), { recursive: true }); await page.screenshot({ path: out }); }
  console.log(JSON.stringify({ url, out, state, logs: logs.slice(-30) }, null, 2));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
