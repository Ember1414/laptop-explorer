/* ============================================================
 * models/io/portSockets.js — 第四轮新增 16 个真实部件
 *
 * 每个部件都是一个独立 partId,含:
 *   - 安装态几何(接口插座 / 风扇转子 / 热管 / 鳍片 / 线束 / 连接器)
 *   - 一个可读的"结构 / 原理"Canvas 图(标准原理 / 设备结构 / 待核实 三态标注)
 *   - 可旋转、可选取、部分带循环动画(播放/暂停经 infoPanel 的 tick 契约)
 *
 * 去重:与现有节点(pmic/clocktree/ecmatrix/chargeric/hallsensor/vrm/wifi/…)
 *   全部不重复;这些是"外部接口插座 / 散热子件 / 线束"的真实子件深化。
 * 资料边界(见 docs/round3/reference/SOURCES_AND_GAPS.md):
 *   - 接口存在性与位置 = B(官方接口布局已锁);
 *   - 内部舌片/接触片/板脚细节 = C(通用结构,未经同款接口高清核验);
 *   - 板级 pin-to-net / 具体针脚 = 未知,图上用虚线 + "待核实"标注,不画成实板走线。
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.ports = {};

(function () {
  const M = () => LX.materials;

  /* ---------- 通用几何小工具 ---------- */
  function mat(color, opts = {}) { return M().mat(color, opts); }
  const GOLD = () => M().mat(0xc9a227, { metalness: 0.9, roughness: 0.3 });
  const STEEL = () => M().mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 });
  const DARK = () => M().mat(0x14171c, { metalness: 0.3, roughness: 0.5 });
  const LCP = () => M().mat(0x24282e, { metalness: 0.2, roughness: 0.55 });

  /* 底板:一块小板,让器件有安装基准,并承载"待核实"虚线脚注 */
  function basePlate(w, d, color = 0x14361f) {
    const g = new THREE.Group();
    const pcb = LX.geo.rbox(w, 0.014, d, mat(color, { roughness: 0.55, metalness: 0.15 }), 0.006, 1);
    pcb.position.y = 0.007;
    g.add(pcb);
    return g;
  }

  /* Canvas 结构/原理图:统一在图框右上角盖"标准原理 / 设备结构 / 待核实"徽标 */
  function diagramPlane(draw, w = 0.9, h = 0.72, evidence = '设备结构', title = '') {
    const cv = document.createElement('canvas');
    const S = 1024;
    cv.width = S; cv.height = Math.round(S * h / w);
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    // 底
    g.fillStyle = '#0a0f14'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(140,200,235,0.35)'; g.lineWidth = 4; g.strokeRect(3, 3, W - 6, H - 6);
    if (title) {
      g.fillStyle = '#cfe3f2';
      g.font = '700 44px "Microsoft YaHei", sans-serif';
      g.textAlign = 'center'; g.fillText(title, W / 2, 66);
      g.strokeStyle = 'rgba(140,200,235,0.25)'; g.beginPath();
      g.moveTo(40, 90); g.lineTo(W - 40, 90); g.stroke();
    }
    try { draw(g, W, H); } catch (e) { g.fillStyle = '#ff7b72'; g.font = '40px sans-serif'; g.fillText('diagram:' + e.message, 40, 200); }
    // 证据徽标(右上角)
    const tagW = 240, tagH = 52, tx = W - tagW - 16, ty = 16;
    g.fillStyle = evidence === '标准原理' ? 'rgba(74,124,220,0.22)' : evidence === '待核实' ? 'rgba(200,150,50,0.24)' : 'rgba(60,150,90,0.24)';
    g.fillRect(tx, ty, tagW, tagH);
    g.strokeStyle = evidence === '标准原理' ? '#7fb4ff' : evidence === '待核实' ? '#e8c06a' : '#7fdc9c';
    g.lineWidth = 3; g.strokeRect(tx, ty, tagW, tagH);
    g.fillStyle = evidence === '标准原理' ? '#a8cfff' : evidence === '待核实' ? '#f0d28c' : '#a8e8c0';
    g.font = '700 30px "Microsoft YaHei", sans-serif'; g.textAlign = 'center';
    g.fillText(evidence, tx + tagW / 2, ty + 35);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.FrontSide }));
    m.position.y = 0.02;
    return m;
  }

  /* 数据驱动:每条注册 id/label/desc/证据 + 3D 几何 + 2D 图 */
  const CATALOG = [];

  function reg(p) { CATALOG.push(p); }

  /* ============ A 组:外部接口插座(7) ============ */
  /* 通用 USB-C / TB4 插座:金属屏蔽壳 + 中央塑胶舌片(上下各 12 触点排)+ 板脚 */
  function usbCGeometry(shellW, shellH, shellD) {
    const g = new THREE.Group();
    const shell = LX.geo.rbox(shellW, shellH, shellD, STEEL(), 0.004, 1);
    shell.position.y = shellH / 2 + 0.014;
    const tongue = LX.geo.rbox(shellW * 0.42, 0.012, shellD * 0.62, LCP(), 0.002, 1);
    tongue.position.y = shellH / 2 + 0.014;
    // 触点排(上下两排,每排 12):只画通用结构,不画 21HM 实板 pin-to-net
    const pinT = [];
    for (let i = 0; i < 12; i++) {
      const px = -shellW * 0.17 + i * (shellW * 0.34 / 11);
      pinT.push({ p: [px, shellH / 2 + 0.0205, 0.12], r: [0, 0, 0] });
      pinT.push({ p: [px, shellH / 2 + 0.0075, 0.12], r: [0, 0, 0] });
    }
    g.add(shell, tongue, LX.instanced.build(new THREE.BoxGeometry(0.006, 0.003, 0.05), GOLD(), pinT));
    // 板脚(安装脚)
    const footT = [[-shellW / 2, 0.012, shellD / 2 - 0.01], [shellW / 2, 0.012, shellD / 2 - 0.01],
      [-shellW / 2, 0.012, -shellD / 2 + 0.01], [shellW / 2, 0.012, -shellD / 2 + 0.01]];
    for (const [fx, fy, fz] of footT) {
      const f = LX.geo.rbox(0.012, 0.024, 0.012, GOLD(), 0.002, 1);
      f.position.set(fx, fy + 0.012, fz);
      g.add(f);
    }
    return g;
  }

  reg({
    id: 'port-tb4-l1', label: '左侧 USB-C/TB4 插座 #1',
    evidence: '标准原理', level: 'B(位置)/C(内部)',
    desc: '左缘后侧第一个 Thunderbolt 4 接口(兼 65W 充电口)。金属屏蔽壳包住中央舌片,舌片上下各有 12 个触点,插头正反插都能导通。TB4 走 PCIe/DP/USB/供电多协议复用,由 CPU 集成的 Thunderbolt 控制器直接驱动。',
    geometry: (g) => { g.add(basePlate(0.5, 0.5)); const s = usbCGeometry(0.13, 0.05, 0.20); s.position.set(0, 0.014, -0.05); g.add(s); },
    diagram(g, W, H) {
      const c = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('USB-C 触点(上排 A / 下排 B 镜像,正反插)', W / 2, 150);
      // 屏蔽壳截面
      g.strokeStyle = '#9fb8d8'; g.lineWidth = 5; g.strokeRect(120, 210, 784, 320);
      g.fillStyle = '#2a3038'; g.fillRect(360, 250, 304, 240); // 舌片
      // 触点
      for (let i = 0; i < 12; i++) {
        const x = 380 + i * 24; c(x, 280, 7, '#e8c06a'); c(x, 460, 7, '#e8c06a');
      }
      g.fillStyle = '#7fd4ff'; g.font = '600 26px sans-serif';
      g.fillText('A1 A4 A7 A12(GND)…', W / 2, 560);
      g.fillText('B1 B4 B7 B12(GND)…', W / 2, 640);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('信号/供电经 CPU 集成 TB4 控制器;板级 pin-to-net 待核实', W / 2, 700);
    },
  });

  reg({
    id: 'port-tb4-l2', label: '左侧 USB-C/TB4 插座 #2',
    evidence: '标准原理', level: 'B(位置)/C(内部)',
    desc: '左缘第二个 Thunderbolt 4 接口(HDMI 前一个)。与 #1 同型、独立插座与独立板脚,接口功能由同一 TB4 控制器分路;两口之间的 lane 分配未取得同板资料,不画成实板走线。',
    geometry: (g) => { g.add(basePlate(0.5, 0.5)); const s = usbCGeometry(0.13, 0.05, 0.20); s.position.set(0, 0.014, -0.05); g.add(s); },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('双 TB4 口共享一个控制器', W / 2, 150);
      g.fillStyle = '#7fb4ff'; g.strokeStyle = '#7fb4ff'; g.lineWidth = 4;
      // 控制器 → 两路
      g.fillRect(160, 300, 200, 120);
      g.beginPath(); g.moveTo(360, 360); g.lineTo(480, 300); g.lineTo(480, 420); g.stroke();
      g.beginPath(); g.moveTo(480, 300); g.lineTo(760, 220); g.stroke();
      g.beginPath(); g.moveTo(480, 420); g.lineTo(760, 500); g.stroke();
      g.fillStyle = '#e8c06a'; g.fillRect(760, 190, 140, 60); g.fillRect(760, 470, 140, 60);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('端口 1 / 端口 2 lane 具体分配待核实(未取得同板资料)', W / 2, 640);
      g.fillText('每个口都能输出 DP 视频、USB 数据与 65W 供电', W / 2, 690);
    },
  });

  reg({
    id: 'port-hdmi', label: 'HDMI 插座',
    evidence: '标准原理', level: 'B(位置)/C(内部)',
    desc: '左缘 HDMI 2.0b 接口。19 引脚金属壳插座,走 4 组 TMDS 差分对 + 时钟 + DDC/热插拔 + 5V 供电。标准 pinout 不等于 21HM 主板实际走线,这里只讲通用 HDMI 结构。',
    geometry: (g) => {
      g.add(basePlate(0.5, 0.5));
      const shell = LX.geo.rbox(0.14, 0.056, 0.20, STEEL(), 0.004, 1); shell.position.y = 0.042;
      const tg = LX.geo.rbox(0.10, 0.010, 0.14, LCP(), 0.002, 1); tg.position.y = 0.042;
      const pinT = [];
      for (let i = 0; i < 19; i++) pinT.push({ p: [-0.045 + (i % 10) * 0.01, 0.047, -0.05 + Math.floor(i / 10) * 0.04], r: [0, 0, 0] });
      g.add(shell, tg, LX.instanced.build(new THREE.BoxGeometry(0.006, 0.004, 0.03), GOLD(), pinT));
    },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('HDMI 信号组(通用,非板级走线)', W / 2, 150);
      const groups = [
        ['TMDS D0±', 160, 0x7fd4ff], ['TMDS D1±', 320, 0x7fd4ff], ['TMDS D2±', 480, 0x7fd4ff],
        ['TMDS CLK±', 640, 0x9ef0a0], ['DDC/CEC', 800, 0xe8c06a],
      ];
      groups.forEach(([n, x, col], i) => {
        g.strokeStyle = col; g.lineWidth = 5;
        g.beginPath(); g.moveTo(120, 260 + i * 30); g.lineTo(880, 260 + i * 30); g.stroke();
        g.fillStyle = col; g.font = '600 28px sans-serif'; g.fillText(n, x, 330 + i * 34);
      });
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('HDMI 2.0b 最高 4K60;具体针脚/板端接法待核实', W / 2, 560);
    },
  });

  function usbAGeometry() {
    const g = new THREE.Group();
    const shell = LX.geo.rbox(0.13, 0.048, 0.20, STEEL(), 0.004, 1); shell.position.y = 0.038;
    const tg = LX.geo.rbox(0.10, 0.010, 0.15, LCP(), 0.002, 1); tg.position.y = 0.038;
    const pinT = [];
    for (let i = 0; i < 4; i++) pinT.push({ p: [-0.037 + i * 0.025, 0.043, 0.0], r: [0, 0, 0] });
    for (let i = 0; i < 5; i++) pinT.push({ p: [-0.05 + i * 0.025, 0.033, -0.045], r: [0, 0, 0] });
    g.add(shell, tg, LX.instanced.build(new THREE.BoxGeometry(0.012, 0.003, 0.05), GOLD(), pinT));
    return g;
  }

  reg({
    id: 'port-usba-l', label: '左侧 USB-A 插座(Always-on)',
    evidence: '标准原理', level: 'B(位置)/C(内部)',
    desc: '左缘前段 USB-A 3.2 Gen1 接口(支持关机充电 Always-on,是否实装以官方资料为准)。4 根 USB 2.0 触点 + 5 根 SuperSpeed 触点分层排列。',
    geometry: (g) => { g.add(basePlate(0.5, 0.5)); const s = usbAGeometry(); s.position.set(0, 0.014, -0.05); g.add(s); },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('USB-A 3.2 Gen1 触点结构', W / 2, 150);
      g.strokeStyle = '#9fb8d8'; g.lineWidth = 5; g.strokeRect(140, 200, 744, 180);
      // 上层 4 pin(2.0)+ 下层 5 pin(SS)
      for (let i = 0; i < 4; i++) { g.fillStyle = '#e8c06a'; g.fillRect(200 + i * 40, 250, 20, 60); }
      for (let i = 0; i < 5; i++) { g.fillStyle = '#7fd4ff'; g.fillRect(200 + i * 36, 250, 20, 60); }
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('GND / D+ / D- / VBUS(上) · SuperSpeed 差分对(下)', W / 2, 430);
      g.fillText('是否 Always-on 供电与该端口关系待官方资料核实', W / 2, 490);
    },
  });

  reg({
    id: 'port-usba-r', label: '右侧 USB-A 插座',
    evidence: '标准原理', level: 'B(位置)/C(内部)',
    desc: '右缘 USB-A 3.2 Gen1 接口。与左口同为 USB-A,但装配方向/板边支撑不同(镜像侧)。无证据表明其具有 Always-on 供电,不标注该特性。',
    geometry: (g) => { g.add(basePlate(0.5, 0.5)); const s = usbAGeometry(); s.rotation.y = Math.PI; s.position.set(0, 0.014, 0.05); g.add(s); },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('USB-A 右侧装配(镜像侧)', W / 2, 150);
      g.strokeStyle = '#9fb8d8'; g.lineWidth = 5; g.strokeRect(140, 200, 744, 200);
      g.fillStyle = '#e8c06a'; g.fillText('VBUS / D- / D+ / GND', W / 2, 280);
      g.fillStyle = '#7fd4ff'; g.fillText('SuperSpeed RX± / TX±', W / 2, 340);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('右口无 Always-on 证据;通用 USB 3.2 结构图', W / 2, 470);
    },
  });

  reg({
    id: 'port-jack', label: '3.5mm 耳麦组合插座',
    evidence: '标准原理', level: 'B(位置)/C(内部)',
    desc: '右缘 3.5mm TRRS 四段组合插座(耳机 + 麦克风)。圆筒内壁分段簧片分别接触 L/R/GND/MIC 四环。CTIA/OMTP 定义与检测电路未核实,只画通用接触结构。',
    geometry: (g) => {
      g.add(basePlate(0.5, 0.5));
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 24),
        STEEL());
      barrel.rotation.z = Math.PI / 2; barrel.position.set(0, 0.045, 0);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.22, 20),
        DARK());
      hole.rotation.z = Math.PI / 2; hole.position.set(0, 0.045, 0);
      // 四段簧片(环)
      const rings = [];
      for (let i = 0; i < 4; i++) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 8, 24), GOLD());
        r.rotation.y = Math.PI / 2; r.position.set(0.06 - i * 0.04, 0.045, 0);
        g.add(r); rings.push(r);
      }
      g.add(barrel, hole);
    },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('TRRS 四段触点(耳机 L/R/GND + 麦克风)', W / 2, 150);
      g.strokeStyle = '#9fb8d8'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(160, 360); g.lineTo(864, 360); g.stroke();
      const seg = [['L', 0xe8c06a, 220], ['R', 0x7fd4ff, 390], ['GND', 0x9ef0a0, 560], ['MIC', 0xd8a6ff, 730]];
      seg.forEach(([n, col, x]) => {
        g.fillStyle = col; g.fillRect(x - 40, 340, 80, 44);
        g.fillStyle = col; g.font = '600 28px sans-serif'; g.fillText(n, x, 440);
      });
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('CTIA / OMTP 定义与检测电路待核实(未取得资料)', W / 2, 520);
    },
  });

  reg({
    id: 'port-kensington', label: 'Kensington nano 锁孔',
    evidence: '设备结构', level: 'B(位置)/C(内部)',
    desc: '右缘 Kensington NanoSaver 锁孔。机壳上的金属加强内衬,配合横向锁舌卡住锁头。内部专利锁机构不臆造,只表现可观察的机壳开孔与内衬方向。',
    geometry: (g) => {
      g.add(basePlate(0.5, 0.5));
      // 机壳开孔 + 金属内衬
      const frame = LX.geo.rbox(0.10, 0.032, 0.05, STEEL(), 0.003, 1); frame.position.y = 0.030;
      const slot = LX.geo.rbox(0.072, 0.030, 0.012, DARK(), 0.002, 1); slot.position.y = 0.030;
      const liner = LX.geo.rbox(0.085, 0.026, 0.04, mat(0x3a4048, { metalness: 0.8, roughness: 0.35 }), 0.002, 1);
      liner.position.y = 0.030;
      g.add(frame, liner, slot);
    },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('Nano 锁孔:横向锁舌卡入', W / 2, 150);
      g.strokeStyle = '#9fb8d8'; g.lineWidth = 5; g.strokeRect(300, 200, 424, 220);
      g.fillStyle = '#2a3038'; g.fillRect(340, 240, 344, 140);
      // 锁舌
      g.fillStyle = '#e8c06a'; g.fillRect(380, 260, 120, 40);
      g.fillStyle = '#7fb4ff'; g.font = '600 28px sans-serif';
      g.fillText('锁舌横移卡住内衬 → 锁头固定', W / 2, 480);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('内部专利锁机构不臆造,仅呈现可观察结构', W / 2, 540);
    },
  });

  /* ============ B 组:散热子件(4) ============ */
  function rotorGeometry(nBlade = 26, r0 = 0.085, r1 = 0.235) {
    const g = new THREE.Group();
    const hub = LX.geo.cyl(0.07, 0.028, M().chip(), 20); hub.position.y = 0.001; g.add(hub);
    // 参数化后掠叶片(与 cooling.js 同源算法,按单转子深化)
    const seg = 16;
    const pos = [], idx = [], rows = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, r = r0 + t * (r1 - r0), th = 0.85 * t * t;
      const yTip = 0.005 * 0.5 * (0.35 + 0.65 * Math.pow(t, 1.25));
      const off = 0.004 * 0.5 * (1 - 0.45 * t);
      const cam = 0.012 * Math.sin(Math.PI * t), th2 = th + cam / r;
      const x = Math.sin(th2) * r, z = Math.cos(th2) * r;
      const tx = Math.cos(th2), tz = -Math.sin(th2);
      rows.push(pos.length / 3);
      pos.push(x - tx * off, -yTip, z - tz * off, x + tx * off, -yTip, z + tz * off,
        x - tx * off, yTip, z - tz * off, x + tx * off, yTip, z + tz * off);
    }
    for (let i = 0; i < seg; i++) {
      const a = rows[i], b = rows[i + 1];
      idx.push(a, a + 1, b, a + 1, b + 1, b, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3,
        a, b, a + 2, a + 2, b, b + 2, a + 1, a + 3, b + 1, a + 3, b + 3, b + 1);
    }
    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bladeGeo.setIndex(idx);
    bladeGeo.computeVertexNormals();
    const bladeT = [];
    for (let i = 0; i < nBlade; i++) bladeT.push({ p: [0, 0, 0], r: [0, -(i / nBlade) * Math.PI * 2, 0] });
    const im = LX.instanced.build(bladeGeo, M().mat(0x4a525e, { metalness: 0.6, roughness: 0.35 }), bladeT);
    im.frustumCulled = false;
    g.add(im);
    g.userData.spin = true;
    return g;
  }

  reg({
    id: 'fan-rotor-l', label: '左离心风扇转子/叶轮',
    evidence: '设备结构', level: 'B(拓扑)/C(叶片细节)',
    desc: '左侧离心风扇(鼓风机)的转子:26 片后掠叶轮 + 轮毂 + 顶环。从上方进风、离心甩向蜗壳出风口。叶片数量/转向按常见同类风机估算,未取得该机风扇实测。',
    geometry: (g) => { g.add(basePlate(0.7, 0.7)); const r = rotorGeometry(); r.position.set(0, 0.03, 0); g.add(r); g.userData.spinObj = r; },
    tick(dt, t, g) { if (g.userData.spinObj) g.userData.spinObj.rotation.y += dt * 6; },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('离心进气 → 叶轮增压 → 侧向排风', W / 2, 150);
      g.strokeStyle = '#7fb4ff'; g.lineWidth = 4;
      g.beginPath(); g.arc(512, 360, 170, 0, 7); g.stroke();
      // 叶片
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2;
        g.strokeStyle = '#9fb8d8'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(512, 360); g.lineTo(512 + Math.sin(a) * 150, 360 + Math.cos(a) * 150); g.stroke();
      }
      g.fillStyle = '#e8c06a'; g.font = '600 28px sans-serif'; g.fillText('进气(轴向)', 512, 200);
      g.fillStyle = '#9ef0a0'; g.fillText('出风(切向)', 730, 360);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif'; g.fillText('叶片数/转向为 C 级估算', W / 2, 560);
    },
  });

  reg({
    id: 'fan-rotor-r', label: '右离心风扇转子/叶轮',
    evidence: '设备结构', level: 'B(拓扑)/C(叶片细节)',
    desc: '右侧离心风扇转子。与左风扇同型,但出风方向相对镜像(向右鳍片)。左右风扇实际几何差异未取得资料,按镜像处理并登记为待核实。',
    geometry: (g) => { g.add(basePlate(0.7, 0.7)); const r = rotorGeometry(); r.rotation.y = Math.PI; r.position.set(0, 0.03, 0); g.add(r); g.userData.spinObj = r; },
    tick(dt, t, g) { if (g.userData.spinObj) g.userData.spinObj.rotation.y -= dt * 6; },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('双风扇联动散热(右为镜像出风)', W / 2, 150);
      g.strokeStyle = '#7fb4ff'; g.lineWidth = 4;
      g.beginPath(); g.arc(350, 360, 150, 0, 7); g.stroke();
      g.beginPath(); g.arc(674, 360, 150, 0, 7); g.stroke();
      g.fillStyle = '#9ef0a0'; g.font = '600 28px sans-serif'; g.fillText('→', 470, 360); g.fillText('→', 794, 360);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('左右风扇几何差异待核实(未取得风扇 FRU 照片)', W / 2, 560);
    },
  });

  reg({
    id: 'fin-stack', label: '散热鳍片组',
    evidence: '设备结构', level: 'B(拓扑)/C(尺寸)',
    desc: '后缘两侧各一组镀镍铜鳍片(28 片 × 0.45mm 厚),热管带来的热量在鳍片间散给气流。是散热模组与后墙排风格栅对接的末端。',
    geometry: (g) => {
      g.add(basePlate(0.9, 0.6));
      const finMat = M().mat(0xc07830, { metalness: 0.92, roughness: 0.34 });
      const finT = [];
      for (let i = 0; i < 20; i++) finT.push({ p: [-0.4 + i * 0.04, 0.03, 0], r: [0, 0, 0] });
      g.add(LX.instanced.build(new THREE.BoxGeometry(0.006, 0.09, 0.22), finMat, finT));
      const frame = LX.geo.rbox(0.82, 0.02, 0.24, M().mat(0x30353d, { metalness: 0.6, roughness: 0.4 }), 0.003, 1);
      frame.position.y = 0.014; g.add(frame);
    },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('热管 → 鳍片 → 气流带走热量', W / 2, 150);
      g.strokeStyle = '#9fb8d8'; g.lineWidth = 5; g.strokeRect(100, 300, 824, 120);
      for (let x = 120; x < 900; x += 34) {
        g.strokeStyle = '#c07830'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x, 300); g.lineTo(x, 420); g.stroke();
      }
      g.fillStyle = '#e8c06a'; g.font = '600 28px sans-serif'; g.fillText('热管(横向)', 240, 280);
      g.fillStyle = '#7fd4ff'; g.fillText('气流 → 后墙格栅', 640, 480);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif'; g.fillText('鳍片 28 片 / 0.45mm 为 C 级估算', W / 2, 560);
    },
  });

  reg({
    id: 'heatpipe', label: '热管与冷头',
    evidence: '设备结构', level: 'B(拓扑)/C(尺寸)',
    desc: '单根 8mm 粗压扁热管横贯机身,中央冷头压在 CPU 上。内部工质在蒸发端吸热汽化、到鳍片端冷凝回流。截面尺寸为参考机型估算。',
    geometry: (g) => {
      g.add(basePlate(1.2, 0.6));
      const pipe = LX.geo.rbox(0.08, 0.025, 0.9, M().copper(), 0.007, 1);
      pipe.position.set(0, 0.05, 0); g.add(pipe);
      const cold = LX.geo.rbox(0.30, 0.014, 0.26, M().copper(), 0.006, 1);
      cold.position.set(0, 0.03, 0); g.add(cold);
      const pad = LX.geo.rbox(0.31, 0.004, 0.27, M().mat(0x5a6b7a, { roughness: 0.85 }), 0.001, 1);
      pad.position.set(0, 0.02, 0); g.add(pad);
    },
    tick(dt, t, g) { /* 可选:粒子相变已由 cooling 节点承载,这里只静态 */ },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('热管:蒸发吸热 → 冷凝放热', W / 2, 150);
      g.strokeStyle = '#c07830'; g.lineWidth = 8;
      g.beginPath(); g.moveTo(100, 360); g.lineTo(924, 360); g.stroke();
      g.fillStyle = '#ff5030'; g.font = '600 28px sans-serif'; g.fillText('蒸发端(CPU)', 240, 330);
      g.fillStyle = '#2a6bff'; g.fillText('冷凝端(鳍片)', 760, 330);
      // 流动箭头
      g.strokeStyle = '#ff5030'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(420, 380); g.lineTo(660, 380); g.stroke();
      g.fillStyle = '#ff5030'; g.fillText('液 → 气 →', 540, 420);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif'; g.fillText('8mm 粗压扁热管;C 级尺寸', W / 2, 520);
    },
  });

  /* ============ C 组:线束/连接器(5) ============ */
  function coaxSection() {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 12), M().mat(0x8f99a6, { metalness: 0.2, roughness: 0.55 }));
    outer.rotation.z = Math.PI / 2; g.add(outer);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.5, 8), GOLD());
    core.rotation.z = Math.PI / 2; g.add(core);
    // 端头 IPEX 插头
    const conn = LX.geo.rbox(0.05, 0.03, 0.04, LCP(), 0.002, 1);
    conn.position.set(0.26, 0, 0); g.add(conn);
    return g;
  }

  reg({
    id: 'cable-wlan-main', label: 'WLAN 主天线同轴线',
    evidence: '设备结构', level: 'B(端点)/C(路径)',
    desc: '板载 WLAN 模组主天线:一根 micro-coax 同轴线从 IPEX 座经铰链走到屏框顶部天线。阻抗连续与扣合结构是 RF 链路的关键。主/辅标签以资料为准。',
    geometry: (g) => { g.add(basePlate(1.2, 0.4)); const c = coaxSection(); c.position.set(0, 0.04, 0); g.add(c); },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('同轴截面:外屏蔽 / 内芯 / 阻抗连续', W / 2, 150);
      g.strokeStyle = '#9fb8d8'; g.lineWidth = 6;
      g.beginPath(); g.arc(512, 360, 130, 0, 7); g.stroke();
      g.fillStyle = '#e8c06a'; g.beginPath(); g.arc(512, 360, 40, 0, 7); g.fill();
      g.fillStyle = '#7fd4ff'; g.font = '600 28px sans-serif';
      g.fillText('外屏蔽(地)', 690, 300); g.fillText('内芯(信号)', 620, 470);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('Main/Aux 标签与板端 IPEX 端点待核实', W / 2, 560);
    },
  });

  reg({
    id: 'cable-wlan-aux', label: 'WLAN 辅天线同轴线',
    evidence: '设备结构', level: 'B(端点)/C(路径)',
    desc: '第二根独立同轴线,走另一条路径到另一侧屏框天线,构成 2×2 MIMO / 分集。空间路径与 A13 不重复。',
    geometry: (g) => { g.add(basePlate(1.2, 0.4)); const c = coaxSection(); c.position.set(0, 0.04, 0); g.add(c); },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('双天线 MIMO / 分集', W / 2, 150);
      g.fillStyle = '#7fb4ff';
      g.fillRect(140, 300, 140, 120); g.fillRect(744, 300, 140, 120);
      g.strokeStyle = '#7fb4ff'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(280, 360); g.lineTo(744, 360); g.stroke();
      g.fillStyle = '#cfe3f2'; g.font = '600 28px sans-serif';
      g.fillText('Main', 210, 440); g.fillText('Aux', 814, 440);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('两根天线空间流,标签以同板资料为准', W / 2, 540);
    },
  });

  reg({
    id: 'cable-edp', label: 'eDP 屏幕排线',
    evidence: '设备结构', level: 'B(端点)/C(路径)',
    desc: '主板 eDP 座到屏幕面板的扁平排线,走 4 组差分 lane + AUX + HPD + 电源,经铰链通道弯折进屏幕总成。实际线束针脚/电压标待核实。',
    geometry: (g) => {
      g.add(basePlate(1.2, 0.4));
      const ribbon = LX.geo.rbox(0.32, 0.006, 0.5, M().mat(0x454c56, { roughness: 0.55 }), 0.003, 1);
      ribbon.position.set(0, 0.03, 0); g.add(ribbon);
      // 加固片
      const stiff = LX.geo.rbox(0.2, 0.006, 0.06, M().mat(0x2b2f36, { metalness: 0.5, roughness: 0.4 }), 0.001, 1);
      stiff.position.set(0, 0.03, 0.25); g.add(stiff);
    },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('eDP 通道(通用,非板级 pin 映射)', W / 2, 150);
      const lanes = [['Lane0±', 0x7fd4ff], ['Lane1±', 0x9ef0a0], ['Lane2±', 0xe8c06a], ['Lane3±', 0xd8a6ff], ['AUX', 0xff8a5c]];
      lanes.forEach(([n, col], i) => {
        g.strokeStyle = col; g.lineWidth = 5;
        g.beginPath(); g.moveTo(120, 240 + i * 44); g.lineTo(880, 240 + i * 44); g.stroke();
        g.fillStyle = col; g.font = '600 28px sans-serif'; g.fillText(n, 160, 230 + i * 44);
      });
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('HPD / 背光供电 / 具体针脚待核实', W / 2, 520);
    },
  });

  reg({
    id: 'conn-battery', label: '电池连接器',
    evidence: '设备结构', level: 'B(存在)/C(针脚)',
    desc: '电池到主板的插接座。维修第一步"断电池"就是垂直拔起这个插头。具体针脚数/定义未取得同板资料,不画确定性板端接法。',
    geometry: (g) => {
      g.add(basePlate(0.5, 0.5));
      const body = LX.geo.rbox(0.12, 0.028, 0.06, LCP(), 0.003, 1); body.position.y = 0.028;
      const latch = LX.geo.rbox(0.06, 0.012, 0.02, M().mat(0x2b2f36, { roughness: 0.7 }), 0.002, 1); latch.position.y = 0.044;
      const pinT = [];
      for (let i = 0; i < 6; i++) pinT.push({ p: [-0.05 + i * 0.02, 0.024, 0], r: [0, 0, 0] });
      g.add(body, latch, LX.instanced.build(new THREE.BoxGeometry(0.008, 0.006, 0.04), GOLD(), pinT));
    },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('电池插头:垂直拔起断电', W / 2, 150);
      g.strokeStyle = '#9fb8d8'; g.lineWidth = 5; g.strokeRect(280, 220, 464, 160);
      for (let i = 0; i < 6; i++) { g.fillStyle = '#e8c06a'; g.fillRect(310 + i * 70, 280, 30, 50); }
      g.fillStyle = '#7fd4ff'; g.font = '600 28px sans-serif';
      g.fillText('垂直拔出 → 断开电池正负与检测', W / 2, 450);
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('针脚数/极性待核实(未取得同板资料)', W / 2, 520);
    },
  });

  reg({
    id: 'cable-speaker', label: '扬声器线束',
    evidence: '设备结构', level: 'B(端点)/C(路径)',
    desc: '左右扬声器到主板的线束与端子,走机壳边缘线槽。数字音频经 codec/功放到扬声器;功放集成位置与端子极性未知。',
    geometry: (g) => {
      g.add(basePlate(1.2, 0.4));
      const w = new THREE.Mesh(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([new THREE.Vector3(-0.5, 0.04, 0), new THREE.Vector3(0, 0.04, 0.08), new THREE.Vector3(0.5, 0.04, 0)]), 32, 0.012, 8, false),
        M().mat(0x3c434e, { roughness: 0.58, metalness: 0.1 }));
      g.add(w);
      const term = LX.geo.rbox(0.06, 0.02, 0.03, LCP(), 0.002, 1); term.position.set(0.5, 0.04, 0); g.add(term);
    },
    diagram(g, W, H) {
      g.fillStyle = '#cfe3f2'; g.font = '700 34px sans-serif'; g.textAlign = 'center';
      g.fillText('数字音频 → codec/功放 → 扬声器', W / 2, 150);
      const nodes = [['数字音频', 180, 0x7fd4ff], ['codec/功放', 430, 0x9ef0a0], ['扬声器', 730, 0xe8c06a]];
      nodes.forEach(([n, x, col]) => { g.fillStyle = col; g.fillRect(x - 70, 300, 140, 80); g.fillStyle = col; g.font = '600 26px sans-serif'; g.fillText(n, x, 440); });
      g.strokeStyle = '#8b98a5'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(250, 340); g.lineTo(360, 340); g.stroke();
      g.beginPath(); g.moveTo(500, 340); g.lineTo(660, 340); g.stroke();
      g.fillStyle = '#8b98a5'; g.font = '26px sans-serif';
      g.fillText('功放集成位置/端子极性待核实', W / 2, 520);
    },
  });

  /* ---------- 对外构建接口 ---------- */
  // 详情视图:3D 几何 + 结构/原理图 + 标题
  LX.models.ports.buildDetail = function (id) {
    const p = CATALOG.find((x) => x.id === id);
    if (!p) return new THREE.Group();
    const g = new THREE.Group();
    g.name = id;
    try { p.geometry(g); } catch (e) {
      window.__errs = window.__errs || [];
      if (window.__errs.length < 20) window.__errs.push('PORTS-GEO:' + id + ':' + e.message);
    }
    // 结构/原理图放在器件前方,面向默认观察方向(相机在 +z,平面默认法线 +z,无需翻转)
    const d = diagramPlane(p.diagram, 1.05, 0.84, p.evidence, p.label);
    d.position.set(0, 0.02, -0.75);
    g.add(d);
    g.userData.tick = (dt, t) => { if (p.tick) { try { p.tick(dt, t, g); } catch (e) { /* 动画异常不阻塞 */ } } };
    return g;
  };

  LX.models.ports.catalog = CATALOG;
  LX.models.ports.byId = function (id) { return CATALOG.find((x) => x.id === id); };
})();
