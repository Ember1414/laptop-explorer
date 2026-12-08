// Read-only application audit. Run from the repository root with Node.js.
const fs = require('fs');
const path = require('path');
const playwrightPath = process.env.LAPTOP_AUDIT_PLAYWRIGHT || 'E:/Projects/ft_lt_play/v2/node_modules/playwright-core';
const { chromium } = require(playwrightPath);
const outputDir = __dirname;

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const report = { date: '2026-10-25', environment: 'Headless Chromium, SwiftShader software rendering; functional audit only, no hardware performance claims', checks: [], screenshots: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    report.pageErrors = errors;
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:8201/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => window.LX && LX.renderer && window.__mgr, { timeout: 30000 });
    const inventory = await page.evaluate(() => {
      const nodes = [];
      function walk(node, parent) {
        nodes.push({ id: node.id, label: node.label, parent, children: node.children.map(child => child.id), hasSpecs: !!node.spec, views: (node.views || []).map(view => view.id), model: String(node.model).slice(0, 200), panels: [...document.querySelectorAll('[data-node]')].filter(el => el.dataset.node === node.id).map(el => el.id) });
        node.children.forEach(child => walk(child, node.id));
      }
      walk(SCENE_TREE, null);
      return { nodes, unmatchedPanels: [...document.querySelectorAll('[data-node]')].filter(el => !nodes.some(node => node.id === el.dataset.node)).map(el => ({ id: el.id, node: el.dataset.node })) };
    });
    fs.writeFileSync(path.join(outputDir, 'module-inventory.json'), JSON.stringify(inventory, null, 2));
    console.log('Inventory:', inventory.nodes.length, 'nodes; unmatched panels:', JSON.stringify(inventory.unmatchedPanels));
    const before = await page.locator('#panel').getAttribute('class');
    await page.locator('#panel-toggle').click();
    const after = await page.locator('#panel').getAttribute('class');
    report.checks.push({ name: 'Panel collapse button', before, after, changesState: before !== after });
    const quality = await page.evaluate(() => [0, 1, 2].map(index => { LX.setQuality(index); return { index, dpr: LX.renderer.getPixelRatio(), label: document.getElementById('quality-btn').textContent }; }));
    report.checks.push({ name: 'Quality levels at device DPR 1', values: quality });
    await page.evaluate(() => LX.setQuality(0));
    await page.mouse.move(1438, 898);
    await page.screenshot({ path: path.join(outputDir, 'current-laptop-desktop.png') });
    report.screenshots.push('current-laptop-desktop.png');
    const targets = ['screen', 'alu', 'ramarray', 'interior', 'motherboard', 'keyswitch'];
    for (const id of targets) {
      try {
        await page.evaluate(id => LX.navigateTo(id), id);
        await page.waitForFunction(id => window.__mgr.stack.at(-1).id === id && !window.__mgr.transitioning, id, { timeout: 20000 });
        const state = await page.evaluate(() => ({ current: window.__mgr.stack.at(-1).id, api: Object.keys(window.__mgr.currentGroup.userData.api || {}), visiblePanels: [...document.querySelectorAll('[data-node]')].filter(el => getComputedStyle(el).display !== 'none').map(el => ({ id: el.id, node: el.dataset.node })), errors: window.__errs || [], proxyCount: window.__mgr.proxies.length }));
        report.checks.push({ name: 'Node build and UI: ' + id, ...state });
        await page.screenshot({ path: path.join(outputDir, 'current-' + id + '.png') });
        report.screenshots.push('current-' + id + '.png');
        console.log('Node checked:', id, 'panels:', JSON.stringify(state.visiblePanels), 'errors:', state.errors.length);
        if (id === 'screen') {
          await page.keyboard.press('ArrowRight');
          report.checks.push({ name: 'Next sibling from screen using ArrowRight', expected: 'mouse', actual: await page.evaluate(() => window.__mgr.stack.at(-1).id) });
        }
      } catch (error) { report.checks.push({ name: 'Node ' + id, error: error.message }); console.log('Audit exception:', id, error.message.slice(0, 160)); }
      fs.writeFileSync(path.join(outputDir, 'runtime-report.json'), JSON.stringify(report, null, 2));
    }
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await mobile.goto('http://127.0.0.1:8201/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await mobile.waitForFunction(() => window.__mgr && window.LX && LX.renderer, { timeout: 30000 });
    report.checks.push({ name: 'Mobile layout and canvas', ...await mobile.evaluate(() => ({ viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, renderDpr: LX.renderer.getPixelRatio(), collapsed: document.getElementById('panel').classList.contains('collapsed'), elements: ['top-actions', 'panel', 'view-strip', 'title'].map(id => { const el = document.getElementById(id), rect = el.getBoundingClientRect(); return { id, x: rect.x, y: rect.y, w: rect.width, h: rect.height }; }) })) });
    await mobile.screenshot({ path: path.join(outputDir, 'current-laptop-mobile.png') });
    report.screenshots.push('current-laptop-mobile.png');
    report.pageErrors = errors;
    fs.writeFileSync(path.join(outputDir, 'runtime-report.json'), JSON.stringify(report, null, 2));
    report.auditStatus = 'Selected desktop nodes and mobile page checked; full module functionality still requires separate verification';
    console.log('Audit saved:', path.join(outputDir, 'runtime-report.json'));
  } catch (error) {
    report.auditStatus = 'Partial audit; see fatalError and per-check results';
    report.fatalError = error.message;
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(path.join(outputDir, 'runtime-report.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
