/* ============================================================
 * models/mainboard/boardParts.js — 主板上的 5 个"可讲原理"的器件
 *
 * 每个 node 都是板级器件 + 一个可动的原理示意,统一契约:
 *   group.userData.tick(dt, t)   —— 由 sceneManager 每帧调用
 * 共同约定:
 *   - 几何尺度 1 单位 = 100 mm(与其它模型一致);
 *   - 颜色只表达"状态"(电源轨/时钟/扫描/充电/磁场),不胡乱发光;
 *   - 每个 node 都带一张画布文字牌,讲清"这一步在做什么"。
 *
 * 资料边界:器件**存在性**有依据(X1C G11 主板上确有 PMIC / 时钟 / EC /
 * 充电 IC / 霍尔),但具体型号、引脚、寄存器未取得 → 示意图只讲拓扑与原理,
 * 不印型号(见 docs/round3/pcb/GAPS.md)。
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.board = {};

(function () {
  const M = () => LX.materials;

  /* ---------- 通用小工具 ---------- */
  function textPlate(text, w = 0.5, color = '#cfe3f2', bg = 'rgba(10,16,22,0.82)') {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = 'rgba(140,200,235,0.5)'; g.lineWidth = 3; g.strokeRect(2, 2, 508, 124);
    g.fillStyle = color;
    g.font = '600 52px "Microsoft YaHei", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 66);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  function boardPatch(w, d) {
    const g = new THREE.Group();
    const pcb = LX.geo.rbox(w, 0.012, d, M().mat(0x14361f, { roughness: 0.55, metalness: 0.15 }), 0.006, 1);
    pcb.position.y = 0.006;
    g.add(pcb);
    // 板边金色焊盘一圈(示意"这是板上的一个区")
    for (const sx of [-1, 1]) {
      const pad = LX.geo.rbox(0.02, 0.002, d * 0.9, M().mat(0xc9a227, { metalness: 0.9, roughness: 0.3 }), 0, 1);
      pad.position.set(sx * (w / 2 - 0.02), 0.0125, 0);
      g.add(pad);
    }
    return g;
  }
  function chip(w, h, d, color = 0x1b1f25) {
    const c = LX.geo.rbox(w, h, d, M().mat(color, { roughness: 0.42, metalness: 0.35, roughnessMap: LX.textures.grain() }), 0.004, 1);
    // 引脚:四边细金条
    const pin = M().mat(0xb9bec6, { metalness: 0.9, roughness: 0.28 });
    const t = [];
    for (let i = 0; i < 6; i++) {
      const o = (i - 2.5) * (w / 7);
      t.push({ p: [o, 0.004, -d / 2 - 0.008], r: [0, 0, 0] });
      t.push({ p: [o, 0.004, d / 2 + 0.008], r: [0, 0, 0] });
    }
    const g = new THREE.Group();
    g.add(c, LX.instanced.build(new THREE.BoxGeometry(w / 12, 0.004, 0.012), pin, t));
    c.position.y = h / 2 + 0.002;
    return g;
  }
  const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

  /* ============================================================
   * 1) PMIC · 电源时序(power sequencing)
   * 原理:主板上电不是"一把全开"。EC/PMIC 按固定顺序使能各路电源,
   * 前一路 Power-Good 有效才放开下一路,避免大电流同时冲击与闩锁。
   * ============================================================ */
  LX.models.board.pmic = function () {
    const g = new THREE.Group();
    g.name = 'pmic';
    g.add(boardPatch(1.4, 0.9));
    const ic = chip(0.24, 0.05, 0.24, 0x15181d);
    ic.position.set(-0.35, 0.012, 0);
    g.add(ic);

    const rails = [
      { label: 'VCCIN 1.8V', color: 0xffb347, at: 0.35 },
      { label: 'VDDQ 1.1V', color: 0x7fd4ff, at: 1.15 },
      { label: '1.8V 辅助', color: 0x9ef0a0, at: 1.95 },
      { label: '3.3V 常驻', color: 0xd8a6ff, at: 2.75 },
    ];
    const bars = [];
    rails.forEach((r, i) => {
      const x = 0.02 + i * 0.28;
      const track = LX.geo.rbox(0.1, 0.004, 0.52, M().mat(0x0d1116, { roughness: 0.8 }), 0.002, 1);
      track.position.set(x, 0.014, 0.06);
      const fillMat = new THREE.MeshStandardMaterial({ color: r.color, emissive: r.color, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.2 });
      // 抬起 8mm 的实心条,压在深色槽上方 —— 0.004 高的薄片会被槽盖住看不见
      const fill = LX.geo.rbox(0.08, 0.012, 0.46, fillMat, 0.004, 1);
      fill.position.set(x, 0.024, 0.06);
      fill.scale.z = 0.02;
      const label = textPlate(r.label, 0.26);
      label.position.set(x, 0.019, -0.28);
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x0a2015, emissive: 0x33ff88, emissiveIntensity: 0, roughness: 0.3 });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), ledMat);
      led.position.set(x, 0.03, -0.16);
      g.add(track, fill, label, led);
      bars.push({ fill, ledMat, at: r.at });
    });
    // 说明牌放到板外的台面上,不压住器件
    const note = textPlate('上电顺序:PG 有效才开下一路', 0.95);
    note.position.set(0.1, 0.002, 0.64);
    g.add(note);

    g.userData.tick = (dt, t) => {
      const cyc = 4.4;
      const u = t % cyc;
      bars.forEach((b) => {
        const k = ease((u - b.at) / 0.35);
        b.fill.scale.z = Math.max(0.001, k);
        b.ledMat.emissiveIntensity = k > 0.98 ? 1.1 + Math.sin(t * 6) * 0.25 : k * 0.6;
        b.ledMat.emissive.setHex(k > 0.98 ? 0x33ff88 : 0xffaa33);
      });
    };
    return g;
  };

  /* ============================================================
   * 2) 时钟树:24 MHz 晶振 → PLL 倍频 → 各域时钟
   * 原理:整块板只有一个"心跳源"(晶振),PLL 把它倍频成 CPU/核显/环形总线
   * 各自的频率;频率越高,脉冲越密。
   * ============================================================ */
  LX.models.board.clockTree = function () {
    const g = new THREE.Group();
    g.name = 'clocktree';
    g.add(boardPatch(1.6, 0.9));
    // 晶振金属壳
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 20),
      M().mat(0xb9bec6, { metalness: 0.9, roughness: 0.25 }));
    can.position.set(-0.55, 0.05, 0);
    const canBase = LX.geo.rbox(0.2, 0.012, 0.14, M().mat(0x2a2e35, { roughness: 0.5 }), 0.003, 1);
    canBase.position.set(-0.55, 0.03, 0);
    const xtalLabel = textPlate('24 MHz 晶振', 0.34);
    xtalLabel.position.set(-0.55, 0.035, 0.26);
    // PLL
    const pll = chip(0.22, 0.05, 0.22, 0x1a1f26);
    pll.position.set(-0.18, 0.012, 0);
    const pllLabel = textPlate('PLL ×N', 0.24);
    pllLabel.position.set(-0.18, 0.075, 0.24);
    g.add(can, canBase, xtalLabel, pll, pllLabel);

    const lanes = [
      { name: 'CPU 2.4 GHz', x: 0.3, speed: 1.9, color: 0xff8a5c },
      { name: '核显 1.3 GHz', x: 0.52, speed: 1.1, color: 0x7fd4ff },
      { name: '环形总线 4.0 GHz', x: 0.74, speed: 2.8, color: 0x9ef0a0 },
    ];
    const dots = [];
    lanes.forEach((ln) => {
      const lane = LX.geo.rbox(0.06, 0.004, 0.9, M().mat(0x0d1116, { roughness: 0.8 }), 0.002, 1);
      lane.position.set(ln.x, 0.015, 0);
      // 三条通道的字牌错开摆,原来 0.3 宽、间距 0.22 会互相压字
      const lab = textPlate(ln.name, 0.19);
      lab.position.set(ln.x, 0.002, 0.55 + (ln.x < 0.5 ? 0 : 0.06));
      g.add(lane, lab);
      const n = 7;
      // 自发光 1.0 会被 Bloom 冲成白色,0.5 才留得住通道颜色
      const mat = new THREE.MeshStandardMaterial({ color: ln.color, emissive: ln.color, emissiveIntensity: 0.5, roughness: 0.35 });
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.008, 0.02), mat, n);
      im.frustumCulled = false;
      g.add(im);
      const list = [];
      for (let i = 0; i < n; i++) list.push({ base: i / n, x: ln.x });
      dots.push({ im, list, speed: ln.speed });
    });

    g.userData.tick = (dt, t) => {
      const m4 = new THREE.Matrix4();
      for (const d of dots) {
        for (let i = 0; i < d.list.length; i++) {
          const p = (d.list[i].base + t * 0.28 * d.speed) % 1;
          m4.makeTranslation(d.list[i].x, 0.022, -0.45 + p * 0.9);
          d.im.setMatrixAt(i, m4);
        }
        d.im.instanceMatrix.needsUpdate = true;
      }
    };
    return g;
  };

  /* ============================================================
   * 3) EC · 键盘矩阵扫描
   * 原理:EC 逐行拉低、逐列读取。某一行被拉低时,若该行某列有键按下,
   * 交叉点导通 → EC 得到 (行,列) 坐标,再查表变成扫描码。
   * ============================================================ */
  LX.models.board.ecMatrix = function () {
    const g = new THREE.Group();
    g.name = 'ecmatrix';
    g.add(boardPatch(1.5, 0.95));
    const COLS = 8, ROWS = 6, PITCH = 0.11;
    const x0 = -0.55, z0 = -0.3;
    const keyMat = () => M().mat(0x2a2f36, { roughness: 0.6, metalness: 0.2 });
    const keyHi = new THREE.MeshStandardMaterial({ color: 0x2a2f36, emissive: 0x66ff99, emissiveIntensity: 0, roughness: 0.5 });
    const keys = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const pressed = (r === 2 && c === 5);
        const m = pressed ? keyHi.clone() : keyMat();
        const k = LX.geo.rbox(0.07, 0.012, 0.07, m, 0.004, 1);
        k.position.set(x0 + c * PITCH, 0.02, z0 + r * PITCH);
        g.add(k);
        keys.push({ r, c, mesh: k, pressed });
      }
    }
    // 行线(沿 x)与列线(沿 z)
    const rowLines = [], colLines = [];
    for (let r = 0; r < ROWS; r++) {
      const l = LX.geo.rbox(COLS * PITCH + 0.1, 0.004, 0.014, M().mat(0x0f1318, { roughness: 0.8 }), 0.002, 1);
      l.position.set(x0 + (COLS - 1) * PITCH / 2, 0.014, z0 + r * PITCH + 0.05);
      g.add(l); rowLines.push(l);
    }
    for (let c = 0; c < COLS; c++) {
      const l = LX.geo.rbox(0.014, 0.004, ROWS * PITCH + 0.1, M().mat(0x0f1318, { roughness: 0.8 }), 0.002, 1);
      l.position.set(x0 + c * PITCH, 0.014, z0 + (ROWS - 1) * PITCH / 2 - 0.03);
      g.add(l); colLines.push(l);
    }
    const ec = chip(0.2, 0.045, 0.2, 0x14181e);
    ec.position.set(0.62, 0.012, 0.1);
    const label = textPlate('EC 逐行扫描 → (行,列) → 扫描码', 0.95);
    label.position.set(-0.05, 0.002, 0.64);
    g.add(ec, label);
    // 扫描码包
    const pktMat = new THREE.MeshStandardMaterial({ color: 0x66ff99, emissive: 0x66ff99, emissiveIntensity: 1.2, roughness: 0.3 });
    const pkt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.05), pktMat);
    pkt.visible = false;
    g.add(pkt);

    const rowScan = new Array(ROWS).fill(0);
    g.userData.tick = (dt, t) => {
      const step = 0.16;
      const idx = Math.floor(t / step) % (ROWS + 2);
      for (let r = 0; r < ROWS; r++) rowScan[r] += ((r === idx ? 1 : 0) - rowScan[r]) * Math.min(dt * 12, 1);
      rowLines.forEach((l, r) => {
        l.material.emissive = l.material.emissive || new THREE.Color(0);
        l.material.emissiveIntensity = rowScan[r] * 1.6;
        l.material.emissive.setHex(0x2f7dff);
      });
      // 命中:扫描到第 2 行且该键被按下
      const hit = idx === 2;
      for (const k of keys) {
        if (!k.pressed) continue;
        k.mesh.material.emissiveIntensity = hit ? 1.6 + Math.sin(t * 12) * 0.4 : 0.05;
      }
      if (hit) {
        const k = keys.find((x) => x.pressed);
        const p = Math.min((t % (step * (ROWS + 2))) / step, 1);
        pkt.visible = true;
        pkt.position.set(k.mesh.position.x + (0.62 - k.mesh.position.x) * p * 0.35, 0.05 + Math.sin(p * Math.PI) * 0.06, k.mesh.position.z + (0.1 - k.mesh.position.z) * p * 0.35);
      } else pkt.visible = false;
    };
    return g;
  };

  /* ============================================================
   * 4) 充电 IC · CC/CV 曲线
   * 原理:锂电先恒流(CC)大电流快充;到 4.2V 后转恒压(CV),
   * 电流指数下降,最后涓流收尾。SoC 越高,电流越小。
   * ============================================================ */
  LX.models.board.chargerIC = function () {
    const g = new THREE.Group();
    g.name = 'chargeric';
    g.add(boardPatch(1.6, 0.9));
    const ic = chip(0.26, 0.05, 0.22, 0x15191f);
    ic.position.set(-0.5, 0.012, 0);
    const coil = LX.geo.cyl(0.09, 0.03, M().mat(0x1b1d22, { roughness: 0.7, metalness: 0.3 }), 24);
    coil.position.set(-0.5, 0.05, 0.32);
    const bat = LX.geo.rbox(0.34, 0.09, 0.24, M().mat(0x22262c, { roughness: 0.7 }), 0.01, 1);
    bat.position.set(0.55, 0.06, 0.3);
    const batTop = textPlate('电池 4.2V 满', 0.3);
    batTop.position.set(0.55, 0.11, 0.3);
    const label = textPlate('CC 恒流 → 4.2V → CV 恒压', 0.95);
    label.position.set(0.0, 0.002, 0.64);
    g.add(ic, coil, bat, batTop, label);

    /* 曲线区:电压(橙)/ 电流(青)两排柱。
     * 柱高基准 16mm —— 原来几何高 1.0(100mm)再乘系数,柱子比整块板还高。 */
    const N = 16, BAR_H = 0.16;
    const vBars = [], iBars = [];
    for (let i = 0; i < N; i++) {
      const x = -0.55 + i * 0.072;
      const vm = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8a3c, emissiveIntensity: 0.45, roughness: 0.4 });
      const im = new THREE.MeshStandardMaterial({ color: 0x7fd4ff, emissive: 0x2f9fd0, emissiveIntensity: 0.45, roughness: 0.4 });
      const vb = LX.geo.rbox(0.034, BAR_H, 0.034, vm, 0.006, 1);
      vb.position.set(x, 0.014 + BAR_H / 2, -0.14);
      const ib = LX.geo.rbox(0.034, BAR_H, 0.034, im, 0.006, 1);
      ib.position.set(x, 0.014 + BAR_H / 2, -0.30);
      g.add(vb, ib);
      vBars.push(vb); iBars.push(ib);
    }
    const legend = textPlate('橙:电压   青:电流', 0.42);
    legend.position.set(-0.3, 0.002, -0.46);
    g.add(legend);

    g.userData.tick = (dt, t) => {
      const cyc = 7.0;
      const u = (t % cyc) / cyc;            // 0..1 = SoC 0..100%
      // 电压:3.0 → 4.2(0..0.8),之后维持
      const v = 3.0 + Math.min(u / 0.8, 1) * 1.2;
      // 电流:CC 1.0,过 0.8 后指数下降到 0.15
      const i = u < 0.8 ? 1.0 : 0.15 + 0.85 * Math.exp(-(u - 0.8) * 18);
      // 以柱底为锚点缩放:位置 = 底部 + 高度/2
      vBars.forEach((b, k2) => {
        const s = Math.max(0.03, ((v - 2.9) / 1.4) * (0.55 + 0.45 * Math.sin(k2 * 0.7 + 1.2)));
        b.scale.y = s;
        b.position.y = 0.014 + (BAR_H * s) / 2;
      });
      iBars.forEach((b, k2) => {
        const s = Math.max(0.03, i * (0.6 + 0.4 * Math.sin(k2 * 0.9 + 0.4)));
        b.scale.y = s;
        b.position.y = 0.014 + (BAR_H * s) / 2;
      });
      // 满电提示牌随 SoC 变亮(不做假容量数字,只做状态)
      batTop.material.opacity = 0.55 + (u > 0.85 ? 0.45 : 0);
    };
    return g;
  };

  /* ============================================================
   * 5) 霍尔传感器 · 合盖检测
   * 原理:屏盖边框里嵌一小块磁铁,机身对应位置是霍尔片。合盖时磁铁靠近,
   * 霍尔片输出翻转 → EC 判定"盖子合上" → 进入睡眠。
   * ============================================================ */
  LX.models.board.hallSensor = function () {
    const g = new THREE.Group();
    g.name = 'hallsensor';
    g.add(boardPatch(1.6, 0.95));
    const ic = chip(0.16, 0.04, 0.12, 0x14181e);
    ic.position.set(0.15, 0.012, 0);
    const label = textPlate('霍尔片 ← 磁铁(屏盖内)', 0.95);
    label.position.set(0.0, 0.002, 0.64);
    g.add(ic, label);

    // 磁铁(可动):从远处滑到霍尔片旁
    const magnet = LX.geo.rbox(0.16, 0.05, 0.12, M().mat(0x8a2b2b, { roughness: 0.5, metalness: 0.35 }), 0.008, 1);
    magnet.position.set(-0.75, 0.09, 0);
    const magLabel = textPlate('磁铁', 0.22);
    magLabel.position.set(0, 0.032, 0);
    magnet.add(magLabel);
    g.add(magnet);

    // 场线:半圆弧(用 TorusGeometry 片段),靠近时变亮变密
    const fieldMat = new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.25, depthWrite: false });
    const fields = [];
    for (let i = 1; i <= 3; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.08 * i, 0.004, 6, 24, Math.PI), fieldMat.clone());
      arc.rotation.z = -Math.PI / 2;
      arc.position.set(0.15, 0.06, 0);
      g.add(arc);
      fields.push(arc);
    }
    // 输出指示:LED + 方波条
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x0a2015, emissive: 0x33ff88, emissiveIntensity: 0.6, roughness: 0.3 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), ledMat);
    led.position.set(0.15, 0.06, 0.22);
    g.add(led);
    const waveMat = new THREE.MeshStandardMaterial({ color: 0x9ef0a0, emissive: 0x3fbf6a, emissiveIntensity: 0.8, roughness: 0.4 });
    const wave = [];
    for (let i = 0; i < 10; i++) {
      const w = LX.geo.rbox(0.05, 0.006, 0.02, waveMat, 0.001, 1);
      w.position.set(-0.3 + i * 0.06, 0.03, -0.3);
      g.add(w); wave.push(w);
    }
    g.userData.tick = (dt, t) => {
      // 4.5s 一个周期:开盖(远)→ 合盖(近,贴住)→ 开盖
      const u = (t % 4.5) / 4.5;
      const close = u < 0.5 ? ease(Math.min(u / 0.22, 1)) : 1 - ease(Math.min((u - 0.5) / 0.3, 1));
      magnet.position.x = -0.75 + close * 0.72;
      const near = close;
      fields.forEach((f, i) => {
        f.material.opacity = 0.10 + near * (0.30 + i * 0.06);
        const s = 0.7 + near * (0.5 + i * 0.12);
        f.scale.setScalar(s);
        f.position.x = 0.15 - near * 0.02 * i;
      });
      ledMat.emissiveIntensity = near > 0.6 ? 1.6 : 0.5;
      ledMat.emissive.setHex(near > 0.6 ? 0xffb347 : 0x33ff88);
      // 方波:合盖时整体抬高(电平翻转)
      wave.forEach((w, i) => {
        const hi = (i % 2 === 0) ? 1 : 0;
        const lvl = near > 0.6 ? (hi ? 0.05 : -0.02) : (hi ? 0.0 : -0.03);
        w.position.y = 0.03 + lvl;
      });
    };
    return g;
  };
})();
