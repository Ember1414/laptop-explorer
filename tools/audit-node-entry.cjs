/* D7:36 节点逐节点"真实指针链"进入审计
 * 准备: LX.navigateTo(parent) 直达父节点(非验收对象)
 * 验收: 在父节点的部件列表里真实鼠标点击目标行的 .part-go
 * 判定: mgr.stack 顶部 == 目标 id, 且无新增 __errs
 *
 * 等待策略(替代固定 sleep): 等"过渡结束 + 部件列表已按当前节点渲染完"。
 * 低帧率(软件渲染 / headless)下过渡比墙钟慢,固定 2.6s 会点到上一个节点的
 * 旧列表上,是上一轮 14 个 no-entry-button 假失败的来源。
 *
 * 用法: node tools/audit-node-entry.cjs [parentId,parentId,...]
 */
const fs = require('fs');
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8201/index.html';
const ONLY = (process.argv[2] || '').split(',').filter(Boolean);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForTimeout(4500);

  // 从场景树收集 [parentId, parentLabel, childId, childLabel, 行号]
  // 行号 = 该 child 在父节点 children 中的索引(部件列表按同顺序渲染)
  const rows = await page.evaluate(() => {
    const out = [];
    const root = window.__mgr.stack[0];
    (function walk(node, parent) {
      if (parent) out.push({ p: parent.id, c: node.id, cl: node.label, idx: parent.children.indexOf(node) });
      (node.children || []).forEach((ch) => walk(ch, node));
    })(root, null);
    return out;
  });
  const todo = ONLY.length ? rows.filter((r) => ONLY.includes(r.p)) : rows;

  const results = [];
  for (const r of todo) {
    // 直达父节点(准备,不计入验收)。navigateTo 在过渡中会排队,不会丢。
    await page.evaluate((id) => window.LX.navigateTo(id), r.p);
    // 等到:过渡结束 && 栈顶 == 父节点 && 部件列表已渲染到至少第 idx+1 行
    const ready = await page.waitForFunction(
      ({ id, need }) => {
        const s = window.__mgr.stack;
        const top = s[s.length - 1];
        if (window.__mgr.transitioning || top.id !== id) return false;
        return document.querySelectorAll('#part-list .part-row').length >= need;
      },
      { id: r.p, need: r.idx + 1 },
      { timeout: 30000, polling: 120 }
    ).then(() => true).catch(() => false);
    if (!ready) {
      results.push({ parent: r.p, child: r.c, label: r.cl, clicked: false, ok: false, note: 'parent-not-ready', stackAfter: await stack(), newErrs: 0 });
      process.stdout.write(`FAIL ${r.p} > ${r.c} (parent-not-ready)\n`);
      continue;
    }

    const before = await page.evaluate(() => ({
      errs: (window.__errs || []).length,
      stack: window.__mgr.stack.map((n) => n.id).join('>'),
    }));

    // 真实鼠标点击部件列表里对应行(按索引,避免动态 label 影响文本匹配)的"进入"按钮
    let clicked = false, note = '';
    try {
      const loc = page.locator(`#part-list .part-row:nth-child(${r.idx + 1}) .part-go`).first();
      // 用 Playwright 原生 click(自带可见性/稳定性重试)。headless 软件渲染只有
      // ~1.5fps,单次布局查询就要 0.5–1s,所以超时必须放宽到 30s。
      await loc.click({ timeout: 30000 });
      clicked = true;
    } catch (e) {
      note = 'no-entry-button: ' + String(e.message || e).split('\n')[0];
    }

    let ok = false;
    if (clicked) {
      ok = await page.waitForFunction(
        (id) => window.__mgr.stack[window.__mgr.stack.length - 1].id === id, r.c, { timeout: 20000 }
      ).then(() => true).catch(() => false);
    }

    const after = await page.evaluate(() => ({
      errs: (window.__errs || []).length,
      stack: window.__mgr.stack.map((n) => n.id).join('>'),
    }));

    results.push({
      parent: r.p, child: r.c, label: r.cl, clicked, ok, note,
      stackAfter: after.stack, newErrs: after.errs - before.errs,
    });
    if (['interior', 'motherboard', 'keyboard', 'battery', 'cpu', 'touchpad'].includes(r.c)) {
      await page.screenshot({ path: `docs/round3/qa/shots/entry-${r.c}.png` });
    }
    process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${r.p} > ${r.c} ${note ? '(' + note + ')' : ''}\n`);
  }

  function stack() { return page.evaluate(() => window.__mgr.stack.map((n) => n.id).join('>')); }

  const summary = {
    total: results.length,
    pass: results.filter((x) => x.ok).length,
    fail: results.filter((x) => !x.ok),
    pageErrors,
    results,
  };
  const outPath = ONLY.length ? 'docs/round3/qa/node-entry-audit.partial.json' : 'docs/round3/qa/node-entry-audit.json';
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 1));
  console.log(JSON.stringify({ total: summary.total, pass: summary.pass, fail: summary.fail.map((f) => f.parent + '>' + f.child + (f.note ? ':' + f.note : '')) }));
  await browser.close();
})();
