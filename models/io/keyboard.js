/* ============================================================
 * models/io/keyboard.js — 键盘与单个按键
 * buildLayout(opts)  真实 15u 笔记本布局:功能行(0.6u)/主键区/空格排,
 *                    键帽宽度按真机排布(Tab 1.5u、Caps 1.75u、Shift
 *                    2.25/2.75u、Space 6.4u…),字符用一张共享图集贴出,
 *                    电源键带指示灯。
 * build()            整机 C 壳键帽井版本(按压契约:userData.keys + baseY)
 * buildKeyboardNode()键盘节点(同一布局放大;高亮放大键 = 下钻入口)
 * keySwitchNode()    单键下钻:剪式支架 + 橡胶穹顶形变 + 薄膜触点导通
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.keyboard = {};

/* ---------- 键帽文字内容(与 15u 排布一一对应) ---------- */
const LEGEND_TEXT = {
  esc: ['esc'],
  F1: ['F1'], F2: ['F2'], F3: ['F3'], F4: ['F4'], F5: ['F5'], F6: ['F6'],
  F7: ['F7'], F8: ['F8'], F9: ['F9'], F10: ['F10'], F11: ['F11'], F12: ['F12'],
  '`': ['`', '~'], '1': ['1', '!'], '2': ['2', '@'], '3': ['3', '#'], '4': ['4', '$'],
  '5': ['5', '%'], '6': ['6', '^'], '7': ['7', '&'], '8': ['8', '*'], '9': ['9', '('],
  '0': ['0', ')'], '-': ['-', '_'], '=': ['=', '+'],
  back: ['Backspace'], tab: ['Tab'],
  Q: ['Q'], W: ['W'], E: ['E'], R: ['R'], T: ['T'], Y: ['Y'], U: ['U'], I: ['I'], O: ['O'], P: ['P'],
  '[': ['[', '{'], ']': [']', '}'], '\\': ['\\', '|'],
  caps: ['Caps'], A: ['A'], S: ['S'], D: ['D'], F: ['F'], G: ['G'], H: ['H'], J: ['J'], K: ['K'], L: ['L'],
  ';': [';', ':'], "'": ["'", '"'], enter: ['Enter'],
  lshift: ['Shift'], Z: ['Z'], X: ['X'], C: ['C'], V: ['V'], B: ['B'], N: ['N'], M: ['M'],
  ',': [',', '<'], '.': ['.', '>'], '/': ['/', '?'], rshift: ['Shift'],
  lctrl: ['Ctrl'], fn: ['Fn'], win: ['Win'], lalt: ['Alt'],
  ralt: ['Alt'], rctrl: ['Ctrl'],
  pwr: [''],
};

/* ---------- 字符片图集:全部键的字符画进一张网格贴图 ----------
 * 根治"字符消失"的【不透明】方案保留:每格背景=键帽色,字符直接画上,
 * 没有任何可丢弃像素;相邻格底色相同,mipmap 渗色不可见。
 * 合批后全键盘共享这一张贴图,实例化字符片按 aLegendUv 偏移取各自格子。 */
function drawLegendCell(g, key, S, ox, oy) {
  // 所有字号/坐标按 k 缩放,128/256 两种格子共用同一段绘制代码
  const k = S / 128;
  g.fillStyle = key === 'pwr' ? '#191c21' : '#1a1d22'; // 与 keycap 材质基色一致(图集不透明)
  g.fillRect(ox, oy, S, S);
  const info = LEGEND_TEXT[key];
  if (info && info[0]) {
    const [main, top] = info;
    g.fillStyle = 'rgba(216,226,235,0.95)';
    if (top) { // 双字符键:左上上档小字 + 居中主字(真机排布)
      g.textAlign = 'left';
      g.font = `600 ${Math.round(28 * k)}px "Segoe UI", monospace`;
      g.fillText(top, ox + 16 * k, oy + 40 * k);
      g.textAlign = 'center';
      g.font = `600 ${Math.round(46 * k)}px "Segoe UI", monospace`;
      g.fillText(main, ox + 64 * k, oy + 98 * k);
    } else if (main.length === 1) {
      // 单字符必须居中:左对齐会在键帽左下方形成“贴纸”感
      g.textAlign = 'center';
      g.font = `600 ${Math.round(56 * k)}px "Segoe UI", monospace`;
      g.fillText(main, ox + 64 * k, oy + 84 * k);
    } else { // 词键(Tab/Caps/Shift/Enter…)
      g.textAlign = 'left';
      g.font = `600 ${Math.round(27 * k)}px "Segoe UI", "Microsoft YaHei", monospace`;
      g.fillText(main, ox + 14 * k, oy + 76 * k);
    }
  }
  if (key === 'pwr') { // 电源符号(圆弧 + 竖线)
    g.strokeStyle = 'rgba(216,226,235,0.95)'; g.lineWidth = 8 * k;
    g.beginPath(); g.arc(ox + 64 * k, oy + 72 * k, 26 * k, -Math.PI / 3, Math.PI + Math.PI / 3); g.stroke();
    g.beginPath(); g.moveTo(ox + 64 * k, oy + 36 * k); g.lineTo(ox + 64 * k, oy + 70 * k); g.stroke();
  }
}

function makeLegendAtlas(keys, cellPx) {
  const grid = Math.max(1, Math.ceil(Math.sqrt(keys.length)));
  const cv = document.createElement('canvas');
  cv.width = cv.height = grid * cellPx;
  const g = cv.getContext('2d');
  const uvOf = new Map();
  keys.forEach((key, i) => {
    const cx = i % grid, cy = Math.floor(i / grid);
    drawLegendCell(g, key, cellPx, cx * cellPx, cy * cellPx);
    // CanvasTexture flipY:画布第 0 行(顶部)对应 v=1
    uvOf.set(key, [cx / grid, 1 - (cy + 1) / grid]);
  });
  const tex = new THREE.CanvasTexture(cv);
  // 颜色统一专项:材质 hex 现按 sRGB 解码(legacyMode=false),图集画布是
  // sRGB 内容,必须按 sRGB 解码才能与键帽同色。旧 LinearEncoding 是对
  // legacy 色彩约定下"贴图比键帽暗 7 倍"的补偿 hack,已随专项废除。
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 8;
  return { tex, grid, uvOf };
}

/* ---------- 15u ANSI 排布(u = 键距,总宽 15u) ----------
 * ThinkPad 功能行与主键区同高(全高 1u),不是 Apple 式半高;
 * 功能行右侧是独立电源键(实机为键盘区右上角)。 */
const KB_ROWS = [
  { h: 1, keys: [['esc', 1], ['gap', 0.5], ['F1', 1], ['F2', 1], ['F3', 1], ['F4', 1], ['F5', 1], ['F6', 1], ['F7', 1], ['F8', 1], ['F9', 1], ['F10', 1], ['F11', 1], ['F12', 1], ['pwr', 1.5]] },
  { h: 1, keys: [['`', 1], ['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['0', 1], ['-', 1], ['=', 1], ['back', 2]] },
  { h: 1, keys: [['tab', 1.5], ['Q', 1], ['W', 1], ['E', 1], ['R', 1], ['T', 1], ['Y', 1], ['U', 1], ['I', 1], ['O', 1], ['P', 1], ['[', 1], [']', 1], ['\\', 1.5]] },
  { h: 1, keys: [['caps', 1.75], ['A', 1], ['S', 1], ['D', 1], ['F', 1], ['G', 1], ['H', 1], ['J', 1], ['K', 1], ['L', 1], [';', 1], ["'", 1], ['enter', 2.25]] },
  { h: 1, keys: [['lshift', 2.25], ['Z', 1], ['X', 1], ['C', 1], ['V', 1], ['B', 1], ['N', 1], ['M', 1], [',', 1], ['.', 1], ['/', 1], ['rshift', 2.75]] },
  { h: 1, keys: [['lctrl', 1.35], ['fn', 1.15], ['win', 1.15], ['lalt', 1.15], ['space', 6.4], ['ralt', 1.15], ['rctrl', 2.65]] },
];

/* ---------- 布局构建(整机与键盘节点共用) ---------- */
LX.models.keyboard.buildLayout = function (opts = {}) {
  // B:键距 19mm(真机 15u = 285mm)。旧值 15.9mm 让整块键盘偏小一号,
  // 两侧留出 40mm 空铝 —— 这是“看着不像真机”最直接的尺寸错误
  const u = opts.u || 0.19;
  const capH = opts.capH || 0.03;
  /* capLift:键帽顶面相对托盘抬起的量。
   * 整机原来 cap 顶 = C 壳面 -0.05mm(几乎齐平),视角一斜就被 C 壳开孔前缘
   * 挡住半颗键 —— 用户反馈"按键和壳体同一平面、有遮挡、每颗键不明显"。
   * 现在整机 +0.010(1mm 露出),键盘节点 +0.02,用真实高度差把键帽"立"起来。 */
  const capLift = opts.capLift || 0;
  const gapU = opts.gapU || 0.075;   // 键缝:0.075u ≈ 1.43mm(真机 ~1mm,略放宽为了可读性)
  const M = LX.materials;
  const g = new THREE.Group();
  const W = 15 * u, D = KB_ROWS.reduce((s, r) => s + r.h, 0) * u;

  // 托盘(整机版大于键帽井开孔,边缘藏进 C 壳下)。
  // 深度只留 0.10 余量:前端必须避开触控板开槽(z 0.5)
  // 托盘 = 键缝里看到的"底":必须比键帽暗一档,否则键与键糊成一片
  const tray = LX.geo.rbox(W + 0.24, 0.06, D + 0.10,
    M.mat(0x0f1216, { roughness: 0.9, metalness: 0.04 }), 0.008, 1);
  // 托盘顶面压到 0.055(低于 C 壳底面),给导光膜留出位置
  tray.position.y = 0.025;
  g.add(tray);
  const trayTop = 0.06;

  /* 键盘背光(导光膜)。键帽抬起 1mm 后,键缝里会直接看到这层膜:
   * 原来的 0.14 加色平面在近景里把整个键缝照成"浅蓝灰底板",键与键反而更糊。
   * 真机只有键帽边缘漏一点光 → 透明度压到 0.05,并且用中间亮/边缘暗的渐变。 */
  if (opts.backlight) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const cg = cv.getContext('2d');
    const grd = cg.createRadialGradient(64, 64, 8, 64, 64, 64);
    grd.addColorStop(0, 'rgba(190,228,255,0.55)');
    grd.addColorStop(0.55, 'rgba(150,200,240,0.22)');
    grd.addColorStop(1, 'rgba(120,170,220,0.06)');
    cg.fillStyle = grd; cg.fillRect(0, 0, 128, 128);
    const gtex = new THREE.CanvasTexture(cv);
    gtex.encoding = THREE.sRGBEncoding;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.97, D * 0.97),
      new THREE.MeshBasicMaterial({
        map: gtex, color: 0xbfe4ff, transparent: true, opacity: 0.05,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.058;   // 键帽底面之上、键帽之下(只从键缝漏出)
    g.add(glow);
  }

  const keyMat = M.keycap();
  const pwrMat = M.mat(0x191c21, { roughness: 0.58, metalness: 0.04, roughnessMap: LX.textures.grain() });
  const keys = [];
  const baseY = trayTop + capH / 2 + capLift;
  const capY = trayTop + capH + capLift;

  /* ---- 合批(F6 最大优化点):先收集键位,再分桶实例化 ----
   * 旧版 74 键 ×(键帽+字符片)≈148 draw call;新版:
   * 键帽按几何尺寸 ~11 个 InstancedMesh + 字符片 1 个图集 InstancedMesh。
   * 按压契约不变:keys 数组元素带 instanceId 位姿(userData.keyInstances)。 */
  const capDefs = [];
  let zCursor = -D / 2;
  for (const row of KB_ROWS) {
    const rowH = row.h * u;
    let xCursor = -W / 2;
    for (const [key, wu] of row.keys) {
      const kw = wu * u;
      if (key !== 'gap') {
        // 键帽 = 键距 - 键缝(见 gapU)
        const cw = kw - u * gapU, cd = rowH - u * gapU;
        // keyId 字段名与 pressKey 契约对齐(sceneManager 读 data.keyId)
        capDefs.push({ keyId: key, x: xCursor + kw / 2, z: zCursor + rowH / 2, cw, cd, baseY });
      }
      xCursor += kw;
    }
    zCursor += rowH;
  }

  /* 键帽:同尺寸共享 RoundedBoxGeometry → 每尺寸 1 个 InstancedMesh */
  const buckets = new Map();
  for (const d of capDefs) {
    if (d.keyId === 'pwr') continue; // 电源键独立(深色键帽 + 指示灯)
    const gk = d.cw.toFixed(4) + '|' + d.cd.toFixed(4);
    let b = buckets.get(gk);
    if (!b) {
      b = { geo: new THREE.RoundedBoxGeometry(d.cw, capH, d.cd, 2, Math.min(capH * 0.35, 0.01)), defs: [] };
      buckets.set(gk, b);
    }
    b.defs.push(d);
  }
  const _m4 = new THREE.Matrix4();
  const _white = new THREE.Color(1, 1, 1);
  for (const b of buckets.values()) {
    const im = new THREE.InstancedMesh(b.geo, keyMat, b.defs.length);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // 按压动画逐帧改矩阵
    im.userData.keyInstances = b.defs;                  // pressKey 按 instanceId 取位姿
    b.defs.forEach((d, i) => {
      _m4.makeTranslation(d.x, d.baseY, d.z);
      im.setMatrixAt(i, _m4);
      // 逐实例颜色(按压反馈用):必须初始化成 1,否则 r147 里未赋值的实例是黑色
      im.setColorAt(i, _white);
    });
    im.instanceColor.needsUpdate = true;
    im.frustumCulled = false; // 实例包围球按原始几何算,必须关掉防误剔除
    keys.push(im);
    g.add(im);
  }

  // F/J 定位凸点:实例无法挂子件 → 独立小件登记进 extras,随按压同步下沉。
  // 底部抬到字符面片之上(0.0038 = 面片 0.002 + 半径 0.0015 + 间隙)——
  // 否则与字符面片相交,旋转时深度打架"闪光"(用户反馈)
  const nubGeo = new THREE.CylinderGeometry(0.008, 0.010, 0.003, 10);
  for (const d of capDefs) {
    if (d.keyId !== 'F' && d.keyId !== 'J') continue;
    const nub = new THREE.Mesh(nubGeo, keyMat);
    // 修复:上轮抬升时误把 position.set(x,y,z) 改成只设 y —— x/z 丢失,
    // 两个凸点都叠在键盘原点(H 键附近)且互相重合深度打架"变亮"
    nub.position.set(d.x, capY + 0.005, d.z + d.cd * 0.30);
    (d.extras || (d.extras = [])).push({ mesh: nub, y0: capY + 0.005 });
    g.add(nub);
  }

  /* 电源键:单件保留普通 Mesh(LED 子件天然跟随按压) */
  const pwrDef = capDefs.find((d) => d.keyId === 'pwr');
  if (pwrDef) {
    const cap = new THREE.Mesh(
      new THREE.RoundedBoxGeometry(pwrDef.cw, capH, pwrDef.cd, 2, Math.min(capH * 0.35, 0.01)), pwrMat);
    cap.position.set(pwrDef.x, baseY, pwrDef.z);
    cap.userData.baseY = baseY;
    cap.userData.keyId = 'pwr';
    if (pwrDef.legendIndex !== undefined) { // 电源键字符片随按压同步
      cap.userData.legendIndex = pwrDef.legendIndex;
      cap.userData.legendY0 = pwrDef.legendY0;
      cap.userData.legendBaseMatrix = pwrDef.legendBaseMatrix;
      cap.userData.legendMesh = pwrDef.legendMesh;
    }
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), M.led(0x51e88c, 1.6));
    led.scale.y = 0.4;
    led.position.set(pwrDef.cw * 0.3, capH / 2 + 0.002, 0);
    cap.add(led);
    keys.push(cap);
    g.add(cap);
  }

  /* 字符片:单位平面实例化 —— 实例矩阵给位姿,aLegendUv 给图集格子偏移。
   * 字符片必须与键帽同一材质类(Standard)+ grain roughnessMap(否则
   * 深色背景下偏亮一档);onBeforeCompile 只偏移 map 采样,颗粒仍全片平铺 */
  const legendKeys = capDefs.filter((d) => d.keyId !== 'space' && LEGEND_TEXT[d.keyId]);
  const atlas = makeLegendAtlas(legendKeys.map((d) => d.keyId), opts.legendSize || 128);
  const legendGeo = new THREE.PlaneGeometry(1, 1);
  const legendMat = new THREE.MeshStandardMaterial({
    map: atlas.tex,
    roughness: 0.6, metalness: 0.08,
    roughnessMap: LX.textures.grain(),
    envMapIntensity: 0.45, // Q4:与 _mat 介质默认一致,近景不发白
    /* 字符片与键帽顶面只隔 0.35mm。深度偏置不用 polygonOffset:
     * 本模型 1 单位 = 100mm,负偏置会被放大成"穿透整个盖板"的假像,
     * 合盖时整片键位字母会浮在 A 壳上(实测)。改为拉大几何间隙。 */
  });
  legendMat.userData.noTint = true; // 悬停高亮豁免:字符恒定不变
  legendMat.onBeforeCompile = (sh) => {
    sh.uniforms.atlasCell = { value: 1 / atlas.grid };
    // 注意:此时 fragmentShader 还是 #include 占位符模板,必须替换占位符本身,
    // 不能替换展开后的 GLSL 片段(首个实现因此静默失效,整张图集压缩成点阵)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', 'attribute vec2 aLegendUv;\nvarying vec2 vLegendUv;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLegendUv = aLegendUv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', 'varying vec2 vLegendUv;\nuniform float atlasCell;\n#include <common>')
      .replace('#include <map_fragment>',
        '#ifdef USE_MAP\n' +
        '  vec4 sampledDiffuseColor = texture2D( map, vUv * atlasCell + vLegendUv );\n' +
        '  diffuseColor *= sampledDiffuseColor;\n' +
        '#endif');
  };
  const legendMesh = new THREE.InstancedMesh(legendGeo, legendMat, legendKeys.length);
  const legendOffs = new Float32Array(legendKeys.length * 2);
  const _q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const _p = new THREE.Vector3(), _s = new THREE.Vector3();
  legendKeys.forEach((d, i) => {
    _m4.compose(_p.set(d.x, capY + 0.0035, d.z), _q, _s.set(d.cw * 0.84, d.cd * 0.84, 1));
    legendMesh.setMatrixAt(i, _m4);
    const uv = atlas.uvOf.get(d.keyId);
    legendOffs[i * 2] = uv[0]; legendOffs[i * 2 + 1] = uv[1];
    // 按压契约:字符片必须随键帽同步下沉(用户反馈"按下后字还在上方")
    // 记录实例索引/基准矩阵/基准高度,sceneManager 的 setKeyInstanceY 按 delta 平移
    d.legendIndex = i;
    d.legendY0 = capY + 0.0035;
    d.legendBaseMatrix = _m4.clone();
    d.legendMesh = legendMesh;
  });
  legendGeo.setAttribute('aLegendUv', new THREE.InstancedBufferAttribute(legendOffs, 2));
  legendMesh.renderOrder = 0; // 与不透明件同序:renderOrder>0 会让它在合盖时压过 A 壳
  legendMesh.frustumCulled = false;
  legendMesh.userData.noOutline = true; // 悬停轮廓不需要 73 个字符框
  g.add(legendMesh);

  return { group: g, keys, u };
};

/* ---------- 整机 C 壳版本(键帽井内,带背光) ---------- */
LX.models.keyboard.build = function () {
  // F1 尺寸骨架:标准 19.05mm(0.75")键距,1.5mm 键程叙事
  /* 整机:键帽顶面抬到 C 壳面之上 6mm 中的 0.6mm(capLift 0.006),
   * 斜视时不再被键帽井前缘吃掉半颗键;合盖仍落在盖板内衬之下(见 tick 校验)。
   * 注意:字符片必须 renderOrder=0 —— 之前设 2 会让它在合盖时压过 A 壳。 */
  return LX.models.keyboard.buildLayout({ u: 0.1905, capH: 0.03, backlight: true, capLift: 0.006 });
};

/* ---------- 键盘节点(放大布局 + 下钻入口) ---------- */
LX.models.keyboard.buildKeyboardNode = function () {
  // C2:键盘节点是特写视图,字符贴图用 256(整机视图仍用 128,省显存)
  const { group: g, keys } = LX.models.keyboard.buildLayout({
    u: 0.2, capH: 0.055, legendSize: 256, capLift: 0.022, gapU: 0.085,
  });
  const M = LX.materials;
  g.userData.keys = keys; // 按压反馈契约

  /* TrackPoint 与三键属于键盘总成:键盘节点里也要有,否则"真实键盘"缺件。
   * 节点视图按 u=0.2 放大,三键另加一小段掌托条承载。 */
  const tpK = 0.2 / 0.1905;
  const palletStrip = LX.geo.rbox(15 * 0.2, 0.02, 0.26,
    M.mat(0x202225, { roughness: 0.64, metalness: 0.1, roughnessMap: LX.textures.grain() }), 0.008, 1);
  palletStrip.position.set(0, 0.05, 0.6 + 0.13); // 顶面 0.06,与三键底面贴合
  g.add(palletStrip);
  // 节点视图键帽顶 = 0.06 + 0.055 + 0.022(capLift) = 0.137;
  // 红帽必须高出键面才看得见 → deckY 0.107(帽顶 ≈0.140)
  g.add(LX.models.laptop.buildTrackPoint({
    x: 0, z: 0.10, deckY: 0.107, scale: tpK,
    btnZ: 0.6 + 0.13, btnY: 0,
  }));

  // 下钻入口:悬浮的放大键(独立材质,避免悬停高亮染色整片键帽)
  /* 入口键:哑光深色键身 + 极弱自发光。之前 metalness 0.1 / roughness 0.65
   * 在造型光下形成镜面热点,经 Bloom 放大成一块白斑(截图里像贴了张便利贴)。 */
  const sw = new THREE.Mesh(
    new THREE.RoundedBoxGeometry(0.34, 0.07, 0.34, 2, 0.022),
    M.mat(0x2b323c, { roughness: 0.86, metalness: 0.02, envMapIntensity: 0.25 }));
  sw.material.emissive = new THREE.Color(0x123a4e);
  sw.material.emissiveIntensity = 0.18;
  sw.name = 'keyswitch';
  sw.position.set(1.42, 0.36, 0.82);
  sw.rotation.z = -0.12;
  const swPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.32, 8),
    M.mat(0x8f97a2, { metalness: 0.8, roughness: 0.3 }));
  swPole.position.set(1.42, 0.18, 0.82);
  g.add(sw, swPole);

  const lab = (() => {
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 128; // 2x 绘制:DPR>1 提示文字不虚
    const cg = cv.getContext('2d');
    cg.font = 'bold 60px "Microsoft YaHei", monospace';
    cg.textAlign = 'center';
    cg.fillStyle = '#8fd4ff';
    cg.fillText('键帽可按压 · 点击高亮键下钻', 512, 84);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, depthTest: false }));
    sp.renderOrder = 10; // 永远置顶:任何角度/遮挡下提示文字都不消失
    sp.scale.set(1.45, 0.18, 1);
    sp.position.set(0, 0.42, 0.9);
    return sp;
  })();
  g.add(lab);
  return g;
};

/* ---------- 单个按键:剪式穹顶 + 薄膜电路 ---------- */
LX.models.keyboard.keySwitchNode = function () {
  const g = new THREE.Group();
  const M = LX.materials;
  const api = {};
  const state = { pressed: false, t: 0 }; // t:0 浮起 → 1 压实

  // 底座(薄膜电路载体)
  const base = LX.geo.rbox(1.3, 0.06, 1.3, M.mat(0x2a3038, { roughness: 0.75 }), 0.012, 2);
  base.position.y = 0.03;
  g.add(base);

  /* ---------- 薄膜电路:两层 PET 片,铜走线 + 触点盘(CanvasTexture) ---------- */
  let _membrane = null;
  function membraneTex() {
    if (_membrane) return _membrane;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g2 = c.getContext('2d');
    g2.fillStyle = '#d8c98a';
    g2.fillRect(0, 0, 256, 256);
    const rnd = LX.textures.random(31);
    // 铜走线:从边缘汇向中心触点
    g2.strokeStyle = 'rgba(190,150,70,0.9)';
    g2.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g2.beginPath();
      g2.moveTo(128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120);
      g2.lineTo(128 + Math.cos(a) * 60, 128 + Math.sin(a) * 60);
      g2.lineTo(128 + Math.cos(a + 0.4) * 42, 128 + Math.sin(a + 0.4) * 42);
      g2.stroke();
    }
    // 触点盘(两个半环)
    g2.fillStyle = '#c9a227';
    g2.beginPath(); g2.arc(118, 128, 26, Math.PI * 0.5, Math.PI * 1.5); g2.fill();
    g2.beginPath(); g2.arc(138, 128, 26, -Math.PI * 0.5, Math.PI * 0.5); g2.fill();
    _membrane = new THREE.CanvasTexture(c);
    _membrane.encoding = THREE.sRGBEncoding;
    return _membrane;
  }
  const filmMat = () => new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.55, roughness: 0.3, clearcoat: 0.6,
    map: membraneTex(),
  });
  const filmLower = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.008, 0.9), filmMat());
  filmLower.position.y = 0.065;
  const filmUpper = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.008, 0.9), filmMat());
  filmUpper.position.y = 0.095;
  g.add(filmLower, filmUpper);

  // 触点(导通时高亮 + 电弧)
  const contactMat = new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.85, roughness: 0.3, emissive: 0x22ff88, emissiveIntensity: 0 });
  const c1 = LX.geo.cyl(0.07, 0.004, contactMat, 18); c1.position.set(0, 0.072, 0);
  const c2 = LX.geo.cyl(0.07, 0.004, contactMat, 18); c2.position.set(0, 0.089, 0);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x66ffb0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  spark.position.set(0, 0.08, 0);
  g.add(c1, c2, spark);

  /* ---------- 剪式支架:两组 X 交叉臂,带真实铰点 ---------- */
  const scissorMat = M.mat(0x565d68, { metalness: 0.7, roughness: 0.35 });
  const scissor = new THREE.Group();
  scissor.position.y = 0.13;
  const arms = [];
  const makeArm = (rot, sx) => {
    const pivot = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.02, 0.62), scissorMat);
    arm.position.z = sx * 0.155;
    // 臂两端的小关节柱(真实剪刀脚的铰点)
    for (const ez of [-0.28, 0.28]) {
      const joint = LX.geo.cyl(0.012, 0.02, scissorMat, 8);
      joint.position.set(0, 0, ez);
      arm.add(joint);
    }
    pivot.add(arm);
    pivot.rotation.x = rot;
    scissor.add(pivot);
    arms.push(pivot);
    return pivot;
  };
  makeArm(0.5, 1); makeArm(-0.5, 1); makeArm(-0.5, -1); makeArm(0.5, -1);
  // 中央铰点(交叉处的轴)
  const centerPin = LX.geo.cyl(0.018, 0.02, scissorMat, 10);
  centerPin.position.y = 0.02;
  scissor.add(centerPin);
  g.add(scissor);

  /* ---------- 橡胶穹顶:LatheGeometry 锥形_snap 翻转轮廓 ---------- */
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0xd8b86a, metalness: 0.05, roughness: 0.6,
    transparent: true, opacity: 0.88, side: THREE.DoubleSide,
  });
  // 真实穹顶轮廓:外缘平贴 → 锥面上升 → 顶部小凸台(触发柱)
  const domeProfile = [];
  const R = 0.27, H = 0.16;
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    domeProfile.push(new THREE.Vector2(R * t, H * Math.pow(t, 1.6)));
  }
  const domeShell = new THREE.Mesh(new THREE.LatheGeometry(domeProfile, 28), domeMat);
  domeShell.rotation.x = Math.PI; // 倒扣:口沿贴上层膜
  domeShell.position.y = 0.098;
  const domeRim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.02, 10, 28), domeMat);
  domeRim.rotation.x = Math.PI / 2;
  domeRim.position.y = 0.098;
  const dome = new THREE.Group();
  dome.add(domeShell, domeRim);
  g.add(dome);

  // 键帽 + 底部触发柱(压穹顶中心)
  const keycap = LX.geo.rbox(0.62, 0.08, 0.62, M.mat(0x3a424e, { roughness: 0.7, roughnessMap: LX.textures.grain() }), 0.028, 3);
  keycap.position.y = 0.34;
  const stem = LX.geo.rbox(0.1, 0.09, 0.1, M.mat(0x2e333b, { roughness: 0.55 }), 0.008, 1);
  stem.position.y = 0.255;
  keycap.add(stem);
  g.add(keycap);

  const lab = (() => {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const cg = cv.getContext('2d');
    cg.font = 'bold 30px "Microsoft YaHei", monospace';
    cg.textAlign = 'center';
    cg.fillStyle = '#8fd4ff';
    cg.fillText('A', 128, 44);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    sp.scale.set(0.3, 0.15, 1);
    sp.position.set(0, 0.46, 0.32);
    return sp;
  })();
  g.add(lab);

  api.press = function () { state.pressed = true; };
  api.release = function () { state.pressed = false; };
  /* 面板契约:装配层(#ks-press / #ks-release)只能通过 userData.api 找到入口。
   * 这里曾漏挂,导致"单个按键"页的按下/松开按钮点了没反应。 */
  g.userData.api = api;

  g.userData.tick = (dt, t) => {
    const target = state.pressed ? 1 : 0;
    const k = state.pressed ? Math.min(dt * 9, 1) : Math.min(dt * 13, 1);
    const prev = state.t;
    state.t += (target - state.t) * k;
    if (!state.pressed && prev > 0.55 && state.t < 0.7) state.t = 0.62; // 回弹顿挫
    const d = state.t;

    // 穹顶形变:压缩 + 外缘外扩;压实瞬间"翻过死点"(中心下沉)
    // (旧代码引用未定义的 domeOuter,每帧抛 ReferenceError,由扫描矩阵抓出)
    dome.scale.set(1 + d * 0.14, 1 - d * 0.62, 1 + d * 0.14);
    dome.position.y = 0.098 - d * 0.012;

    // 键帽 + 触发柱下沉
    keycap.position.y = 0.34 - d * 0.1;
    stem.position.y = 0.255 - d * 0.1;

    // 剪刀脚收拢(臂绕中心铰点转角变化)
    const armAngle = 0.5 - d * 0.34;
    arms[0].rotation.x = armAngle;
    arms[1].rotation.x = -armAngle;
    arms[2].rotation.x = -armAngle;
    arms[3].rotation.x = armAngle;
    scissor.position.y = 0.13 - d * 0.045;

    // 触点导通
    const conducting = d > 0.82;
    contactMat.emissiveIntensity += ((conducting ? 1.6 : 0) - contactMat.emissiveIntensity) * Math.min(dt * 12, 1);
    spark.material.opacity = conducting ? (0.55 + Math.sin(t * 30) * 0.35) : 0;
    spark.scale.setScalar(conducting ? 0.8 + Math.sin(t * 18) * 0.25 : 0.001);

    // 状态浮标(与 #ks-press / #ks-release 联动;旧实现从未写过这个节点)
    const ksEl = document.getElementById('ks-status');
    if (ksEl) {
      const s = conducting ? '按下 — 穹顶压扁到底,两层薄膜触点导通(电弧 = 信号发出)'
        : d > 0.05 ? '回弹中 — 剪式支架复位,触点即将断开'
          : '未按下 — 剪式支架撑起,触点断开';
      if (ksEl.textContent !== s) ksEl.textContent = s;
    }
  };

  return g;
};;
