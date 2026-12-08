/* 第四轮端到端交互用例（真实指针 / 真实键盘，不用 LX.* 直调替代交互）
 *
 * 覆盖 E2E_RESULTS.md 里此前「未执行」的行:
 *   U09  过渡中连点 / 动画中取消 / 模块导航切页
 *   U17  原理页状态: pipeline 汇编、alu 位翻转
 *   U18  原理页状态: cache 命中对比、ramarray 地址选中
 *   U19  原理页状态: cell 充放电、display 刷新率、keyswitch 按压、battery 充放电
 *   U08  拆盖 → 复原 → 进入 M.2 → NAND → 返回
 *   U12  电脑模式窗口拖动（真实指针按在屏幕标题栏上拖）
 *   U21  阅读机位 → 屏幕双击进入（此前因过渡太慢超时未取到终态）
 *
 * 低帧率提醒: headless 软件渲染约 1.5–3fps,一次点击的"命中检测 → 派发"之间
 * 面板可能正好重排,首次点击会被吞掉(真机 60fps 基本不会)。所以统一用
 * clickUntil(选择器, 判定) —— 点一次读一次,不成立再点,最多 3 次。
 *
 * 用法: node tools/e2e-cases.cjs [U09a,U17,...]
 */
const fs = require('fs');
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8201/index.html';
const ONLY = (process.argv[2] || '').split(',').filter(Boolean);
const SHOTS = 'docs/round3/qa/shots';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(URL, { waitUntil: 'load' });

  /* ---------- 基础工具 ---------- */
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const stack = () => ev(() => window.__mgr.stack.map((n) => n.id).join('>'));
  const top = () => ev(() => window.__mgr.stack[window.__mgr.stack.length - 1].id);
  const txt = (sel) => ev((s) => { const e = document.querySelector(s); return e ? (e.innerText || '').trim() : null; }, sel);
  const visible = (sel) => ev((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }, sel);
  const click = (sel) => page.locator(sel).first().click({ timeout: 30000 });
  const key = (k) => page.keyboard.press(k);
  const settle = (timeout = 45000) => page.waitForFunction(
    () => !window.__mgr.transitioning, null, { timeout, polling: 150 });
  const sleep = (ms) => page.waitForTimeout(ms);

  // 点一次 → 读一次 → 不成立再点(低帧率下首次点击可能落在重排窗口里)
  async function clickUntil(sel, verify, tries = 3, waitMs = 900) {
    for (let i = 0; i < tries; i++) {
      await click(sel);
      await sleep(waitMs);
      if (await verify()) return true;
    }
    return false;
  }
  const textHas = (sel, re) => async () => re.test((await txt(sel)) || '');

  // 直达节点(准备步骤,不计入验收):等"过渡结束 + 栈顶正确 + 部件列表已按本节点渲染"
  async function nav(id) {
    await ev((nid) => window.LX.navigateTo(nid), id);
    await page.waitForFunction((nid) => {
      const s = window.__mgr.stack;
      const t = s[s.length - 1];
      if (window.__mgr.transitioning || t.id !== nid) return false;
      const rows = document.querySelectorAll('#part-list .part-row').length;
      return rows === t.children.length || t.children.length === 0;
    }, id, { timeout: 45000, polling: 150 });
    await sleep(350); // 面板文字换行会让按钮位置再挪一次
  }

  // 用真实指针点部件列表第 idx 行(按索引,避免 label 变化影响)
  async function listClick(idx) {
    const p = await ev((i) => {
      const el = document.querySelector(`#part-list .part-row:nth-child(${i}) .part-go`);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return [b.x + b.width / 2, b.y + b.height / 2];
    }, idx);
    if (!p) throw new Error('part-row#' + idx + ' 不存在');
    await page.mouse.click(p[0], p[1]);
  }
  const enterList = async (childId) => {
    const idx = await ev((cid) => {
      const s = window.__mgr.stack; const t = s[s.length - 1];
      return t.children.findIndex((c) => c.id === cid);
    }, childId);
    if (idx < 0) throw new Error('当前节点没有子节点 ' + childId);
    for (let i = 0; i < 3; i++) {
      await listClick(idx + 1);
      const ok = await page.waitForFunction((cid) => window.__mgr.stack[window.__mgr.stack.length - 1].id === cid,
        childId, { timeout: 20000, polling: 150 }).then(() => true).catch(() => false);
      if (ok) return;
    }
    throw new Error('点不进 ' + childId);
  };

  // 屏幕逻辑坐标(1024×640) → 页面像素
  const screenPt = (u, v) => ev(([uu, vv]) => {
    const s = window.__mgr.currentGroup.getObjectByName('screen');
    if (!s) return null;
    const mesh = s.children[0];
    const S = window.LX.profile.screen;
    const p = new (window.THREE.Vector3)((uu / 1024 - 0.5) * S.W, (0.5 - vv / 640) * S.H, 0.001);
    mesh.localToWorld(p);
    p.project(window.__cam);
    return [(p.x * 0.5 + 0.5) * window.innerWidth, (-p.y * 0.5 + 0.5) * window.innerHeight];
  }, [u, v]);

  const os = () => ev(() => {
    let s = null;
    window.__mgr.currentGroup.traverse((o) => { if (o.userData && o.userData.os) s = o.userData.os; });
    return s ? {
      wins: JSON.parse(JSON.stringify(s.wins)), focus: s.focus,
      pos: JSON.parse(JSON.stringify(s.winPos)),
      cursor: [Math.round(s.cursor.x), Math.round(s.cursor.y)],
    } : null;
  });

  const shot = (id) => page.screenshot({ path: `${SHOTS}/e2e-${id}.png` });
  const errs = () => ev(() => (window.__errs || []).length);

  /* ---------- 用例 ---------- */
  const CASES = [
    {
      id: 'U09a', title: '过渡中连点两个部件 → 落在最后一次请求',
      async run(t) {
        await nav('laptop');
        const pts = await ev(() => [...document.querySelectorAll('#part-list .part-go')].map((e) => {
          const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2];
        }));
        await page.mouse.click(pts[2][0], pts[2][1]);   // 触控板
        await page.mouse.click(pts[7][0], pts[7][1]);   // 主机内部(过渡进行中就点)
        await page.waitForFunction(() => window.__mgr.stack[window.__mgr.stack.length - 1].id === 'interior',
          null, { timeout: 45000, polling: 150 });
        await settle();
        t.detail = { stack: await stack() };
        return (await top()) === 'interior';
      },
    },
    {
      id: 'U09b', title: '下钻动画进行中按 ESC → 动画结束后回上级',
      async run(t) {
        await nav('laptop');
        await enterList('interior');        // 等栈顶已切到 interior(第三段运镜仍在跑)
        await key('Escape');                // 此时 transitioning 为真 → 应排队返回
        await page.waitForFunction(() => window.__mgr.stack.length === 1, null, { timeout: 45000, polling: 150 });
        await settle();
        t.detail = { stack: await stack() };
        return (await top()) === 'laptop';
      },
    },
    {
      id: 'U09c', title: '模块导航:搜索"主板"并点击跳转',
      async run(t) {
        await nav('laptop');
        await click('#nav-btn');
        await page.locator('#nav-search').fill('主板');
        await sleep(400);
        const items = await ev(() => [...document.querySelectorAll('#nav-tree .nav-item')]
          .filter((e) => e.style.display !== 'none').map((e) => e.textContent));
        await page.locator('#nav-tree .nav-item', { hasText: '主板' }).first().click({ timeout: 30000 });
        await page.waitForFunction(() => window.__mgr.stack[window.__mgr.stack.length - 1].id === 'motherboard',
          null, { timeout: 45000, polling: 150 });
        await settle();
        await click('#nav-btn'); // 收起导航
        t.detail = { filtered: items.slice(0, 6), stack: await stack() };
        return (await top()) === 'motherboard';
      },
    },
    {
      id: 'U17', title: 'pipeline 汇编:运行 → 寄存器变化 → 重置',
      async run(t) {
        await nav('pipeline');
        const panel = await visible('#asm-panel');
        const base = await txt('#asm-status');
        const ran = await clickUntil('#asm-run', textHas('#asm-status', /运行/));
        const changed = await page.waitForFunction(
          () => /[ABD]=[1-9]/.test(document.getElementById('asm-status').innerText),
          null, { timeout: 30000, polling: 200 }).then(() => true).catch(() => false);
        const afterRun = await txt('#asm-status');
        const reset = await clickUntil('#asm-reset', textHas('#asm-status', /已重置/));
        const afterReset = await txt('#asm-status');
        t.detail = { panel, base, afterRun, afterReset };
        return panel && ran && changed && reset && /^A=0 B=0 D=0/.test(afterReset || '');
      },
    },
    {
      id: 'U17b', title: 'alu 位翻转:A/B/Cin 按钮 → 状态浮标同步',
      async run(t) {
        await nav('alu');
        const base = await txt('#alu-status');
        const aOk = await clickUntil('#alu-a', textHas('#alu-status', /A=1/));
        const bOk = await clickUntil('#alu-b', textHas('#alu-status', /B=1/));
        const cOk = await clickUntil('#alu-cin', textHas('#alu-status', /Cin=1/));
        const final = await txt('#alu-status');
        const btnA = await txt('#alu-a');
        t.detail = { base, final, btnA };
        return aOk && bOk && cOk && /A\s*=\s*1/.test(btnA || '') && /Sum=1/.test(final || '');
      },
    },
    {
      id: 'U18', title: 'cache 命中 / 未命中对比',
      async run(t) {
        await nav('cache');
        const base = await txt('#cache-status');
        const hitOk = await clickUntil('#cache-hit', textHas('#cache-status', /命中:数据就在/));
        const hit = await txt('#cache-status');
        const missOk = await clickUntil('#cache-miss', textHas('#cache-status', /未命中:数据从内存/));
        const miss = await txt('#cache-status');
        t.detail = { base, hit, miss };
        return hitOk && missOk && hit !== miss;
      },
    },
    {
      id: 'U18b', title: 'ramarray 随机地址 / 选中单元',
      async run(t) {
        await nav('ramarray');
        const base = await txt('#ram-status');
        const rndOk = await clickUntil('#ram-random', textHas('#ram-status', /行 \d+.*列 \d+/));
        const rnd = await txt('#ram-status');
        await page.locator('#ram-row').fill('12');
        await page.locator('#ram-col').fill('34');
        const selOk = await clickUntil('#ram-select', textHas('#ram-status', /行 12.*列 34/));
        const sel = await txt('#ram-status');
        t.detail = { base, rnd, sel };
        return rndOk && selOk;
      },
    },
    {
      id: 'U19a', title: 'cell 放电 / 充电 / 刷新',
      async run(t) {
        await nav('cell');
        const disOk = await clickUntil('#cell-discharge', textHas('#cell-status', /存储值 0/));
        const dis = await txt('#cell-status');
        const chgOk = await clickUntil('#cell-charge', textHas('#cell-status', /存储值 1/));
        const chg = await txt('#cell-status');
        const refOk = await clickUntil('#cell-refresh', async () => !!(await txt('#cell-status')));
        const ref = await txt('#cell-status');
        t.detail = { dis, chg, ref };
        return disOk && chgOk && refOk && !/电荷不足/.test(chg || '');
      },
    },
    {
      id: 'U19b', title: 'display 60Hz / 120Hz 切换',
      async run(t) {
        await nav('display');
        const ok120 = await clickUntil('#hz-120', textHas('#hz-label', /120/));
        const l120 = await txt('#hz-label');
        const ok60 = await clickUntil('#hz-60', textHas('#hz-label', /^60/));
        const l60 = await txt('#hz-label');
        t.detail = { l120, l60 };
        return ok120 && ok60;
      },
    },
    {
      id: 'U19c', title: 'keyswitch 按下 / 松开(面板按钮 → 穹顶压扁/回弹)',
      async run(t) {
        await nav('keyswitch');
        const pressOk = await clickUntil('#ks-press', textHas('#ks-status', /按下/), 3, 1200);
        const p = await txt('#ks-status');
        const relOk = await clickUntil('#ks-release', textHas('#ks-status', /未按下|回弹/), 3, 1200);
        const r = await txt('#ks-status');
        t.detail = { press: p, release: r };
        return pressOk && relOk && p !== r;
      },
    },
    {
      id: 'U19d', title: 'batterycore 充电 / 放电',
      async run(t) {
        await nav('batterycore');
        const cOk = await clickUntil('#bat-charge', textHas('#battery-status', /充电/));
        const c = await txt('#battery-status');
        const dOk = await clickUntil('#bat-discharge', textHas('#battery-status', /放电/));
        const d = await txt('#battery-status');
        t.detail = { charge: c, discharge: d };
        return cOk && dOk;
      },
    },
    {
      id: 'U08', title: '拆盖(4 步) → 复原 → 进 M.2 → NAND → 返回',
      async run(t) {
        await nav('interior');
        const hasBtn = await ev(() => !!document.querySelector('#td-next') && !!document.querySelector('#td-reset'));
        for (let i = 1; i <= 4; i++) {
          await clickUntil('#td-next', async () => (await ev(() => window.__mgr.currentGroup.userData.teardown.step)) >= i, 3, 1100);
        }
        const step4 = await ev(() => window.__mgr.currentGroup.userData.teardown.step);
        await clickUntil('#td-reset', async () => (await ev(() => window.__mgr.currentGroup.userData.teardown.step)) === 0, 3, 1100);
        const step0 = await ev(() => window.__mgr.currentGroup.userData.teardown.step);
        await settle();
        await enterList('m2');
        await settle();
        const atM2 = await top();
        await enterList('nand');
        await settle();
        const atNand = await top();
        await key('Escape');
        await page.waitForFunction(() => window.__mgr.stack.length === 3, null, { timeout: 45000, polling: 150 });
        await settle();
        await key('Escape');
        await page.waitForFunction(() => window.__mgr.stack.length === 2, null, { timeout: 45000, polling: 150 });
        await settle();
        t.detail = { hasBtn, step4, step0, atM2, atNand, stack: await stack() };
        return hasBtn && step4 === 4 && step0 === 0 && atM2 === 'm2' && atNand === 'nand' && (await top()) === 'interior';
      },
    },
    {
      id: 'U12', title: '电脑模式:真实指针拖窗口标题栏',
      async run(t) {
        await nav('laptop');
        await key('p');
        await page.waitForFunction(() => document.body.classList.contains('pc-mode'), null, { timeout: 45000, polling: 150 });
        await settle();
        const before = await os();
        const nx = before.pos.notepad[0], ny = before.pos.notepad[1];
        const a = await screenPt(nx + 220, ny + 16);   // 标题栏中点
        const b = await screenPt(nx + 310, ny + 62);
        await page.mouse.move(a[0], a[1]);
        await sleep(200);
        await page.mouse.down();
        await page.mouse.move(b[0], b[1], { steps: 8 });
        await sleep(200);
        await page.mouse.up();
        await sleep(700);
        const after = await os();
        const moved = Math.abs(after.pos.notepad[0] - before.pos.notepad[0]) > 20
          || Math.abs(after.pos.notepad[1] - before.pos.notepad[1]) > 20;
        await shot('U12');
        await key('Escape');
        await page.waitForFunction(() => !document.body.classList.contains('pc-mode'), null, { timeout: 45000, polling: 150 });
        t.detail = { before: before.pos.notepad, after: after.pos.notepad, moved };
        return moved;
      },
    },
    {
      id: 'U21', title: '阅读机位 → 屏幕双击进入(此前超时未取到终态)',
      async run(t) {
        await nav('laptop');
        await click('#view-strip button[data-view="read"]');
        await page.waitForFunction(() => {
          const s = window.__mgr.currentGroup.getObjectByName('screen');
          const m = s && s.children[0] && s.children[0].material;
          return !!(m && m.emissiveMap && m.emissiveMap.image && m.emissiveMap.image.width >= 1536);
        }, null, { timeout: 45000, polling: 250 });
        const texW = await ev(() => {
          const s = window.__mgr.currentGroup.getObjectByName('screen');
          return s.children[0].material.emissiveMap.image.width;
        });
        const c = await screenPt(512, 330);
        await page.mouse.click(c[0], c[1]);
        await sleep(900);
        await page.mouse.click(c[0], c[1]);
        let ok = true;
        await page.waitForFunction(() => window.__mgr.stack[window.__mgr.stack.length - 1].id === 'screen',
          null, { timeout: 45000, polling: 150 }).catch(() => { ok = false; });
        await settle();
        t.detail = { texW, stack: await stack(), state: await ev(() => window.LX.getState()) };
        return ok && (await top()) === 'screen';
      },
    },
    {
      id: 'U04', title: '深链接 ?n=screen / ?n=display 与两者切换',
      async run(t) {
        const c = await t.browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
        const p2 = await c.newPage();
        const pe = [];
        p2.on('pageerror', (e) => pe.push(e.message));
        const probe = async (id) => {
          await p2.goto(URL + '?n=' + id, { waitUntil: 'domcontentloaded', timeout: 90000 });
          await p2.waitForFunction(() => window.__mgr && window.LX && !window.__mgr.transitioning, null, { timeout: 90000 });
          await p2.waitForTimeout(2500);
          return p2.evaluate(() => {
            // 两个节点都应带同一套"屏总成":有 screen 对象 + 同样量级的网格
            let meshes = 0;
            let texW = 0;
            window.__mgr.currentGroup.traverse((o) => {
              if (!o.isMesh) return;
              meshes++;
              const ms = Array.isArray(o.material) ? o.material : [o.material];
              ms.forEach((m) => {
                const img = m && ((m.emissiveMap && m.emissiveMap.image) || (m.map && m.map.image));
                if (img && img.width > texW) texW = img.width;
              });
            });
            return {
              top: window.__mgr.stack[window.__mgr.stack.length - 1].id,
              label: (document.getElementById('node-label') || {}).innerText || '',
              hasScreen: !!window.__mgr.currentGroup.getObjectByName('screen'),
              meshes,
              texW,
              errs: (window.__errs || []).length,
              search: location.search,
            };
          });
        };
        const a = await probe('screen');
        const b = await probe('display');
        await p2.evaluate(() => window.LX.navigateTo('screen'));
        const back = await p2.waitForFunction(() => window.__mgr.stack[window.__mgr.stack.length - 1].id === 'screen',
          null, { timeout: 40000, polling: 150 }).then(() => true).catch(() => false);
        await c.close();
        t.detail = { screen: a, display: b, back, pageErrors: pe };
        // 两个别名指向同一套屏总成:网格数/贴图宽高必须一致(同资产),各自零错误
        return a.top === 'screen' && b.top === 'display'
          && a.meshes > 50 && a.meshes === b.meshes && a.texW === b.texW
          && a.label !== b.label
          && a.errs === 0 && b.errs === 0 && pe.length === 0 && back;
      },
    },
    {
      id: 'U06', title: '隔离模式(压暗其它件) → 关闭后材质零残留',
      async run(t) {
        await nav('interior');
        const snap = () => ev(() => {
          const mats = [];
          let dim = 0;
          window.__mgr.currentGroup.traverse((o) => {
            if (!o.isMesh || o.userData.isHitbox) return;
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            ms.forEach((m) => {
              if (!m) return;
              if (m.opacity < 0.6) dim++;
              mats.push([m.uuid, Math.round(m.opacity * 1000) / 1000, m.transparent ? 1 : 0, m.depthWrite ? 1 : 0]);
            });
          });
          return { mats, dim };
        });
        const before = await snap();
        // 真实指针悬停到一个部件上,隔离才有目标
        const pt = await ev(() => {
          const g = window.__mgr.currentGroup.getObjectByName('battery');
          if (!g) return null;
          const box = new (window.THREE.Box3)().setFromObject(g);
          const c = box.getCenter(new (window.THREE.Vector3)());
          c.project(window.__cam);
          return [(c.x * 0.5 + 0.5) * window.innerWidth, (-c.y * 0.5 + 0.5) * window.innerHeight];
        });
        if (pt) { await page.mouse.move(pt[0], pt[1]); await sleep(1200); }
        const hovered = await ev(() => (window.__mgr.hovered && window.__mgr.hovered.userData.childNode || {}).id || null);
        const topBefore = await top();
        const on = await clickUntil('#isolate-btn', async () => !!(await ev(() => window.__mgr.isolated)));
        const onSnap = await snap();
        const off = await clickUntil('#isolate-btn', async () => !(await ev(() => window.__mgr.isolated)));
        await sleep(700);
        const after = await snap();
        const diff = [];
        const n = Math.min(before.mats.length, after.mats.length);
        for (let i = 0; i < n; i++) {
          if (before.mats[i].join('|') !== after.mats[i].join('|')) diff.push({ i, b: before.mats[i], a: after.mats[i] });
        }
        t.detail = {
          hovered, on, off, mats: before.mats.length,
          dimBefore: before.dim, dimIsolated: onSnap.dim, dimAfter: after.dim,
          diffCount: diff.length, diffSample: diff.slice(0, 3),
          top: [topBefore, await top()],
        };
        return hovered === 'battery' && on && off
          && onSnap.dim > before.dim * 3            // 其它件确实被压暗
          && before.mats.length === after.mats.length
          && diff.length === 0                      // 关闭后逐材质零残留
          && (await top()) === topBefore;
      },
    },
    {
      id: 'U20', title: '画质:手动三档 / 自动 / 手档不被静默改 / DPR=2 缓冲',
      async run(t) {
        await nav('laptop');
        const diag = () => ev(() => {
          const d = window.LX.quality.diag();
          return { mode: d.mode, tier: d.tier, r: +d.r.toFixed(2), buf: d.drawingBuffer.slice(), fps: d.fps };
        });
        const d0 = await diag();
        const seq = [];
        for (let i = 0; i < 3; i++) { await click('#quality-btn'); await sleep(900); seq.push(await diag()); }
        // 手档稳定性:停在"性能·手动",4s 后不得被自动策略静默改掉
        const manual = seq[2];
        await sleep(4000);
        const stillManual = await diag();
        await click('#quality-btn'); await sleep(900);
        const autoBack = await diag();
        // DPR=2:高清档 r 应为 dpr,max 2,缓冲翻倍
        const c = await t.browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
        const p2 = await c.newPage();
        await p2.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await p2.waitForFunction(() => window.LX && window.__mgr, null, { timeout: 90000 });
        await p2.waitForTimeout(3000);
        const d2 = await p2.evaluate(() => { const d = LX.quality.diag(); return { r: +d.r.toFixed(2), buf: d.drawingBuffer.slice(), dpr: d.sysDPR, css: d.css }; });
        await c.close();
        t.detail = { d0, seq, stillManual, autoBack, d2 };
        const bufOk = seq.concat([autoBack]).every((s) => s.buf[0] === Math.round(1440 * s.r) && s.buf[1] === Math.round(900 * s.r));
        return d0.mode === 'auto' && seq[0].mode === 'manual' && seq[0].tier === '高清'
          && seq[1].tier === '标准' && seq[2].tier === '性能'
          && stillManual.tier === manual.tier && stillManual.mode === 'manual' && stillManual.r === manual.r
          && autoBack.mode === 'auto' && autoBack.tier === '高清'
          && bufOk
          && Math.abs(d2.r - 2) < 0.01 && d2.buf[0] === 2880 && d2.buf[1] === 1800;
      },
    },
    {
      id: 'U24', title: 'GPU 上下文丢失 → 恢复;资源面零外部贴图',
      async run(t) {
        const c = await t.browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
        const p2 = await c.newPage();
        const types = {};
        const pe = [];
        p2.on('request', (r) => { types[r.resourceType()] = (types[r.resourceType()] || 0) + 1; });
        p2.on('pageerror', (e) => pe.push(e.message));
        await p2.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await p2.waitForFunction(() => window.__mgr && window.LX && !window.__mgr.transitioning, null, { timeout: 90000 });
        await p2.waitForTimeout(2000);
        const triBefore = await p2.evaluate(() => LX.renderer.info.render.triangles);
        const lose = await p2.evaluate(() => {
          const cv = document.querySelector('canvas');
          const gl = cv.getContext('webgl2') || cv.getContext('webgl');
          const ext = gl && gl.getExtension('WEBGL_lose_context');
          if (!ext) return { ok: false };
          window.__glExt = ext; // 同一个扩展对象才能还回上下文
          ext.loseContext();
          return { ok: true };
        });
        await p2.waitForTimeout(1800);
        const during = await p2.evaluate(() => ({
          lostFlag: !!window.__mgr.contextLost,
          hint: (document.getElementById('hint-err') || {}).textContent || '',
          errs: (window.__errs || []).length,
        }));
        await p2.evaluate(() => { if (window.__glExt) window.__glExt.restoreContext(); });
        const restored = await p2.waitForFunction(() => window.__mgr && !window.__mgr.contextLost,
          null, { timeout: 25000, polling: 250 }).then(() => true).catch(() => false);
        await p2.waitForTimeout(2500);
        const after = await p2.evaluate(() => ({
          lostFlag: !!window.__mgr.contextLost,
          tri: LX.renderer.info.render.triangles,
          calls: LX.renderer.info.render.calls,
          hint: (document.getElementById('hint-err') || {}).textContent || '',
        }));
        // 恢复后仍然可交互
        await p2.evaluate(() => window.LX.navigateTo('interior'));
        const back = await p2.waitForFunction(() => window.__mgr.stack[window.__mgr.stack.length - 1].id === 'interior',
          null, { timeout: 45000, polling: 150 }).then(() => true).catch(() => false);
        await c.close();
        t.detail = { triBefore, lose, during, restored, after, back, types, pageErrors: pe };
        const noImage = !types.image && !types.font; // 全部为本地脚本,零外部贴图
        return lose.ok && during.lostFlag && /上下文丢失/.test(during.hint)
          && restored && !after.lostFlag && after.tri > 1000 && after.calls > 0 && back && noImage;
      },
    },
    {
      id: 'U25', title: '全节点逐个:构建 + 把该节点面板按钮都点一遍',
      async run(t) {
        const ids = await ev(() => {
          const out = [];
          (function walk(n) { out.push(n.id); (n.children || []).forEach(walk); })(window.__mgr.stack[0]);
          return out;
        });
        const bad = [];
        let clicks = 0;
        const missing = [];
        for (const id of ids) {
          await ev((nid) => window.LX.navigateTo(nid), id);
          const ok = await page.waitForFunction((nid) => {
            const s = window.__mgr.stack;
            return !window.__mgr.transitioning && s[s.length - 1].id === nid;
          }, id, { timeout: 45000, polling: 150 }).then(() => true).catch(() => false);
          if (!ok) { bad.push({ id, why: 'nav-timeout' }); continue; }
          await sleep(250);
          const before = await errs();
          const btns = await ev(() => {
            const out = [];
            [...document.querySelectorAll('.overlay-panel')]
              .filter((el) => getComputedStyle(el).display !== 'none')
              .forEach((p) => p.querySelectorAll('button').forEach((b) => { if (!b.disabled) out.push(b.id); }));
            return out;
          });
          if (!btns.length) {
            const hasMesh = await ev(() => {
              let n = 0;
              window.__mgr.currentGroup.traverse((o) => { if (o.isMesh || o.isInstancedMesh) n++; });
              return n;
            });
            if (hasMesh < 3) missing.push(id);
          }
          for (const b of btns) {
            try { await page.locator('#' + b).click({ timeout: 12000 }); } catch (e) { /* 单点失败记在 erro */ }
            clicks++;
            await sleep(300);
          }
          const after = await errs();
          if (after > before) bad.push({ id, newErrs: after - before, first: await ev(() => (window.__errs || []).slice(-1)[0]) });
        }
        t.detail = { nodes: ids.length, clicks, bad, thin: missing };
        return bad.length === 0 && missing.length === 0 && clicks >= 20;
      },
    },
    {
      id: 'U26', title: '长时运行:24 次节点循环后的资源计数/错误',
      async run(t) {
        await nav('laptop');
        const nodes = ['laptop', 'interior', 'motherboard', 'keyboard', 'screen', 'cpu', 'cooling', 'memory'];
        const samples = [];
        for (let i = 0; i < 24; i++) {
          const id = nodes[i % nodes.length];
          await ev((nid) => window.LX.navigateTo(nid), id);
          await page.waitForFunction((nid) => {
            const s = window.__mgr.stack;
            return !window.__mgr.transitioning && s[s.length - 1].id === nid;
          }, id, { timeout: 45000, polling: 150 }).catch(() => {});
          await sleep(1100);
          samples.push(await ev(() => ({
            geo: LX.renderer.info.memory.geometries,
            tex: LX.renderer.info.memory.textures,
            prog: LX.renderer.info.programs.length,
            errs: (window.__errs || []).length,
          })));
        }
        const s = samples[2];
        const e = samples[samples.length - 1];
        t.detail = { first: s, last: e, maxGeo: Math.max(...samples.map((x) => x.geo)), maxTex: Math.max(...samples.map((x) => x.tex)) };
        const geoOk = e.geo <= Math.round(s.geo * 1.3) + 15;
        const texOk = e.tex <= Math.round(s.tex * 1.3) + 10;
        const errOk = e.errs === 0;
        return geoOk && texOk && errOk;
      },
    },
  ];

  const todo = ONLY.length ? CASES.filter((c) => ONLY.includes(c.id)) : CASES;
  const results = [];
  for (const c of todo) {
    const errBefore = await errs();
    const t = { detail: null, browser };
    let ok = false, note = '';
    const t0 = Date.now();
    try {
      ok = await c.run(t);
    } catch (e) {
      note = String(e.message || e).split('\n')[0];
    }
    const errAfter = await errs();
    try { await shot(c.id); } catch (e) { /* 截图失败不影响判定 */ }
    const r = { id: c.id, title: c.title, ok: !!ok, note, ms: Date.now() - t0, detail: t.detail, newErrs: errAfter - errBefore };
    results.push(r);
    process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${c.id} ${c.title}${note ? ' · ' + note : ''} (${r.ms}ms)\n`);
    if (t.detail) process.stdout.write('     ' + JSON.stringify(t.detail) + '\n');
    // 回整机,保证用例之间互不影响
    await ev(() => window.LX.navigateTo('laptop')).catch(() => {});
    await settle().catch(() => {});
  }

  const summary = {
    total: results.length,
    pass: results.filter((r) => r.ok).length,
    fail: results.filter((r) => !r.ok),
    pageErrors,
    results,
  };
  // 只跑子集时与已有结果合并,保证 e2e-cases.json 始终是"一条用例一行"的完整台账
  const OUT = 'docs/round3/qa/e2e-cases.json';
  let merged = summary;
  if (ONLY.length) {
    try {
      const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
      const map = new Map(prev.results.map((r) => [r.id, r]));
      results.forEach((r) => map.set(r.id, r));
      const all = [...map.values()];
      merged = {
        total: all.length,
        pass: all.filter((r) => r.ok).length,
        fail: all.filter((r) => !r.ok),
        pageErrors: prev.pageErrors.concat(pageErrors),
        results: all,
      };
    } catch (e) { /* 首次运行没有旧台账,直接写当前结果 */ }
  }
  fs.writeFileSync(OUT, JSON.stringify(merged, null, 1));
  console.log(JSON.stringify({ total: merged.total, pass: merged.pass, fail: merged.fail.map((f) => f.id + (f.note ? ':' + f.note : '')) }));
  await browser.close();
})();
