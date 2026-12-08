/* M1 统一设备状态验收:负载/风扇/电量/刷新率跨节点持久 + 无报错。
 * 用法:node tools/m1-devicestate.cjs [URL] [OUT]
 * 前置:python serve.py 8202 (项目根)
 *
 * 说明:headless 下 RAF 会被节流,真实等待无法代表模拟时间。
 * 模拟推进用 deviceState.step(1/30) 直接驱动固定步长逻辑(纯计算,
 * 不渲染);再用 __pumpRAF(2) 轻泵两帧让模型 tick 刷新状态栏。
 * 导航与按钮点击仍走真实浏览器交互。 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const URL = process.argv[2] || 'http://127.0.0.1:8202/index.html';
const OUT = process.argv[3] || 'docs/samples';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, cond, detail) => results.push({ name, pass: !!cond, detail: detail || '' });
const log = (s) => console.log('[m1] ' + s);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errs0 = [];
  page.on('pageerror', (e) => errs0.push('pageerror:' + e.message));

  const advance = (seconds) => page.evaluate((sec) => {
    const n = Math.round(sec * 30);
    for (let i = 0; i < n; i++) LX.deviceState.step(1 / 30);
    if (window.__pumpRAF) window.__pumpRAF(2); // 让 tick 刷新状态栏 DOM
  }, seconds);

  const navigate = async (id, ms = 1800) => {
    await page.evaluate((x) => { window.LX.navigateTo(x); }, id);
    await sleep(ms);
  };

  log('loading ' + URL);
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.LX && window.LX.getState && window.LX.getState() !== 'transitioning', null, { timeout: 30000 });
  await sleep(1500);

  // 1) 散热节点:拉满负载,风扇惯性升速
  log('step 1: cooling');
  await navigate('cooling');
  await page.evaluate(() => { window.__mgr.currentGroup.userData.api.setLoad(0.9); });
  await advance(4);
  const st1 = await page.evaluate(() => ({
    load: LX.deviceState.state.cpuLoad,
    omega: LX.deviceState.state.fanOmega,
    status: (document.getElementById('cooling-status') || {}).textContent || '',
  }));
  ok('负载写入 deviceState', Math.abs(st1.load - 0.9) < 1e-6, 'load=' + st1.load);
  ok('风扇惯性升速(>25 rad/s)', st1.omega > 25, 'omega=' + st1.omega.toFixed(2));
  ok('状态栏显示高负载与 RPM', /负载 90%/.test(st1.status) && /RPM/.test(st1.status), st1.status);

  // 2) 电池卷芯:放电 + SOC 积分
  log('step 2: batterycore');
  await navigate('batterycore');
  await page.evaluate(() => { window.__mgr.currentGroup.userData.api.setMode('discharge'); });
  const soc0 = await page.evaluate(() => LX.deviceState.state.batterySOC);
  await advance(3);
  const st2 = await page.evaluate(() => ({
    soc: LX.deviceState.state.batterySOC,
    mode: LX.deviceState.state.batteryMode,
    status: (document.getElementById('battery-status') || {}).textContent || '',
  }));
  ok('充放电方向持久', st2.mode === 'discharge', 'mode=' + st2.mode);
  ok('SOC 随放电下降', st2.soc < soc0, `soc ${soc0.toFixed(4)} -> ${st2.soc.toFixed(4)}`);
  ok('状态栏显示电量百分比', /电量 \d+%/.test(st2.status), st2.status);

  // 3) 回到散热:滑块/转速不重置(此前会回 35% + 怠速)
  log('step 3: back to cooling');
  await navigate('cooling');
  const st3 = await page.evaluate(() => ({
    slider: (document.getElementById('cool-load') || {}).value,
    omega: LX.deviceState.state.fanOmega,
  }));
  ok('重进散热:滑块同步到 90', st3.slider === '90', 'slider=' + st3.slider);
  ok('重进散热:转速保持高位不重置', st3.omega > 20, 'omega=' + st3.omega.toFixed(2));
  await page.screenshot({ path: path.join(OUT, 'm1-cooling-persist.png') });

  // 4) 显示器:120Hz 写入状态,重进节点保持(DOM 文案 + 3D 标签)
  log('step 4: display');
  await navigate('display');
  await page.evaluate(() => { document.getElementById('hz-120').click(); });
  await sleep(400);
  const st4 = await page.evaluate(() => ({ hz: LX.deviceState.state.displayHz }));
  ok('120Hz 写入 deviceState', st4.hz === 120, 'hz=' + st4.hz);
  await navigate('cache', 1500);
  await navigate('display');
  const st5 = await page.evaluate(() => ({
    label: (document.getElementById('hz-label') || {}).textContent || '',
    status: (document.getElementById('hz-status') || {}).textContent || '',
  }));
  ok('重进显示节点:120Hz 保持', /120/.test(st5.label) && /120/.test(st5.status),
    'label=' + st5.label + ' | status=' + st5.status.slice(0, 30));

  // 5) 充电按钮切回 charge + SOC 回升
  log('step 5: charge back');
  await navigate('batterycore');
  await page.evaluate(() => { document.getElementById('bat-charge').click(); });
  const socC0 = await page.evaluate(() => LX.deviceState.state.batterySOC);
  await advance(3);
  const socC1 = await page.evaluate(() => ({
    soc: LX.deviceState.state.batterySOC,
    mode: LX.deviceState.state.batteryMode,
  }));
  ok('充电按钮切回 charge 且 SOC 上升', socC1.mode === 'charge' && socC1.soc > socC0,
    `${socC0.toFixed(4)} -> ${socC1.soc.toFixed(4)}`);

  // 6) 固定步长确定性:相同输入推进相同步数,结果一致
  log('step 6: determinism');
  const det = await page.evaluate(() => {
    const DS = LX.deviceState;
    const snap = () => ({ omega: DS.state.fanOmega, soc: DS.state.batterySOC });
    DS.set('cpuLoad', 0.5); DS.set('batteryMode', 'discharge');
    const a0 = snap(); for (let i = 0; i < 90; i++) DS.step(1 / 30); const a1 = snap();
    DS.state.fanOmega = a0.omega; DS.state.batterySOC = a0.soc;
    for (let i = 0; i < 90; i++) DS.step(1 / 30); const b1 = snap();
    return { dOmega: Math.abs(a1.omega - b1.omega), dSoc: Math.abs(a1.soc - b1.soc) };
  });
  ok('固定步长模拟可重复', det.dOmega < 1e-9 && det.dSoc < 1e-9,
    `dOmega=${det.dOmega} dSoc=${det.dSoc}`);

  // 7) 全场景树逐节点构建/首帧 tick 审计(抓 model() 内的构建期异常,如 TDZ)
  log('step 7: all-node build audit');
  page.setDefaultTimeout(120000);
  const audit = await page.evaluate(() => {
    const badBuild = [], badTick = [];
    let count = 0;
    (function walk(node) {
      count++;
      if (typeof node.model === 'function') {
        let g = null;
        try { g = node.model(); }
        catch (e) { badBuild.push(node.id + ':' + ((e && e.message) || e)); }
        if (g && g.userData && typeof g.userData.tick === 'function') {
          try { g.userData.tick(0.016, 1); }
          catch (e) { badTick.push(node.id + ':' + ((e && e.message) || e)); }
        }
      }
      (node.children || []).forEach(walk);
    })(SCENE_TREE);
    return { count, badBuild, badTick };
  });
  ok('场景树遍历有效(≥30 节点)', audit.count >= 30, 'nodes=' + audit.count);
  ok('全部节点 model() 构建无异常', audit.badBuild.length === 0, JSON.stringify(audit.badBuild.slice(0, 5)));
  ok('全部节点首帧 tick 无异常', audit.badTick.length === 0, JSON.stringify(audit.badTick.slice(0, 5)));

  // 8) 实验重置:恢复确定性起点(与视角重置互不覆盖)
  const rst = await page.evaluate(() => {
    LX.deviceState.set('cpuLoad', 0.9);
    LX.deviceState.set('displayHz', 120);
    LX.deviceState.reset();
    return { load: LX.deviceState.state.cpuLoad, hz: LX.deviceState.state.displayHz, omega: LX.deviceState.state.fanOmega };
  });
  ok('reset 恢复默认状态', rst.load === 0.35 && rst.hz === 60 && rst.omega === 6,
    JSON.stringify(rst));

  // 9) 全程无运行错误
  const runtimeErrs = await page.evaluate(() => (window.__errs || []).slice());
  ok('window.__errs 为空', runtimeErrs.length === 0 && errs0.length === 0,
    JSON.stringify(runtimeErrs.concat(errs0).slice(0, 5)));

  await browser.close();

  let fail = 0;
  for (const r of results) {
    console.log((r.pass ? 'PASS' : 'FAIL') + '  ' + r.name + (r.detail ? '  | ' + r.detail : ''));
    if (!r.pass) fail++;
  }
  console.log(fail === 0 ? '\nALL PASS' : `\n${fail} FAILED`);
  process.exit(fail === 0 ? 0 : 1);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(2); });
