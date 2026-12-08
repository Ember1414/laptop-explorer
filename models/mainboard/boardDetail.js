/* ============================================================
 * models/mainboard/boardDetail.js — 主板细节层(阶段:真实感继续升级)
 *
 * 在既有主板(PCB/芯片封装/VRM/M.2/BIOS/网卡/Codec)之上叠加
 * 一整层"以前被省略的真实细节",全部按 QUALITY_BASELINE 铁律执行:
 *   1  CPU 插槽骨架(框 + 斜角定位标记 + 螺丝柱)
 *   2  PCH 屏蔽罩(折弯金属罩 + 蚀刻通风点阵 + 激光印字)
 *   3  FFC/ZIF 排线座 ×2(翻盖锁扣 + 实体排线,接显示/触控)
 *   4  风扇 4-pin 供电座(防呆缺口 + 独立引脚)
 *   5  USB 内部 9-pin 双排针座
 *   6  CR2032 纽扣电池 + 弹簧卡扣座(CMOS 后备电源)
 *   7  测试点焊盘阵列(金色 PAD + 丝印框)
 *   8  状态 LED 组(电源绿 / 充电琥珀 / 大写蓝,呼吸动画)
 *   9  电解电容组(顶部 K 字防爆槽,焊盘脚)
 *  10  散热硅脂垫(CPU/GPU 与热管接触面,哑光灰)
 *  11  排针测试环(示波器钩点)
 *  12  板边认证丝印标签(FCC/CE/回收标,贴图)
 *
 * 摆放避让:CPU(0.22,-0.35) GPU(-0.05,-0.52) PCH(-0.25,0.28)
 *   VRM(顶部 -0.42..0.35) M.2(0.95,0.33) BIOS(0.32,0.58)
 *   WiFi(0.35,0.62) Codec(-1.15,0.55) 内存(-1.25,-0.6)
 *   安装孔(±0.85,±0.68)
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.boardDetail = {};

const MBD = LX.materials;

/* ---------- 材质(每次 build 新建,dispose 契约) ---------- */
function mkDetailMats() {
  return {
    frame: MBD.mat(0x3a3f47, { metalness: 0.65, roughness: 0.4, roughnessMap: LX.textures.grain() }),
    shield: MBD.mat(0x9aa2ad, { metalness: 0.88, roughness: 0.38, roughnessMap: LX.textures.brushed() }),
    shieldDark: MBD.mat(0x3a4048, { metalness: 0.78, roughness: 0.46, roughnessMap: LX.textures.grain() }),
    shieldInner: MBD.mat(0x4a525e, { metalness: 0.6, roughness: 0.5 }),
    gold: MBD.mat(0xc9a227, { metalness: 0.95, roughness: 0.2 }),
    blackConn: MBD.mat(0x101318, { metalness: 0.25, roughness: 0.5, roughnessMap: LX.textures.grain() }),
    whiteConn: MBD.mat(0xd8dce2, { roughness: 0.5 }),
    latch: MBD.mat(0x2b2f36, { roughness: 0.55 }),
    ribbon: MBD.mat(0xc8a05a, { metalness: 0.55, roughness: 0.35 }),
    coinCell: MBD.mat(0xb0b8c2, { metalness: 0.9, roughness: 0.25 }),
    holder: MBD.mat(0x565d68, { metalness: 0.75, roughness: 0.35 }),
    padGray: MBD.mat(0x6a6f78, { metalness: 0.05, roughness: 0.95 }),
    ledPower: MBD.led(0x33ff88, 1.8),
    ledCharge: MBD.led(0xffb033, 1.4),
    ledCaps: MBD.led(0x4c9fff, 1.2),
    silk: MBD.mat(0xe8eaee, { roughness: 0.5 }),
    copper: MBD.copper(),
  };
}

/* ---------- 1. CPU 插槽骨架 ---------- */
LX.models.boardDetail.socketFrame = function (mats, cx, cz) {
  const g = new THREE.Group();
  // 四段框(斜切角,矩形环)
  const F = 0.30, T = 0.045, H = 0.035;
  const mkSeg = (w, d, x, z) => {
    const seg = LX.geo.rbox(w, H, d, MBD.mat(0x2a3038, { metalness: 0.3, roughness: 0.6, roughnessMap: LX.textures.grain() }), 0.006, 1);
    seg.position.set(x, 0.052 + H / 2, z);
    g.add(seg);
  };
  mkSeg(F * 2, T, cx, cz - F);       // 后
  mkSeg(F * 2, T, cx, cz + F);       // 前
  mkSeg(T, F * 2 - T * 2, cx - F, cz);
  mkSeg(T, F * 2 - T * 2, cx + F, cz);
  // 四角定位三角标记(丝印)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const mark = LX.geo.rbox(0.035, 0.002, 0.035, mats.gold, 0, 1);
    mark.position.set(cx + sx * (F - 0.02), 0.053 + H + 0.001, cz + sz * (F - 0.02));
    mark.rotation.y = Math.PI / 4;
    g.add(mark);
  }
  // 插槽拉杆(侧边,斜置)
  const lever = LX.geo.rbox(0.025, 0.02, 0.24, mats.gold, 0.004, 1);
  lever.position.set(cx + F + 0.05, 0.062, cz - 0.1);
  lever.rotation.y = 0.35;
  lever.rotation.x = -0.12;
  g.add(lever);
  void T;
  return g;
};

/* ---------- 2. PCH 屏蔽罩(折弯金属 + 蚀刻通风点阵) ---------- */
let _ventTex = null, _ventTexDark = null;
function ventTexture(dark) {
  if (dark && _ventTexDark) return _ventTexDark;
  if (!dark && _ventTex) return _ventTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (dark) {
    // 深色冲压网:浅色网点在深底上,远看是金属纹理而非"透明膜"
    g.fillStyle = '#33383f';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(200,210,222,0.55)';
    for (let y = 8; y < 120; y += 12)
      for (let x = 8; x < 120; x += 12) {
        g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
      }
    g.fillStyle = 'rgba(190,200,214,0.8)';
    g.font = 'bold 13px monospace';
    g.fillText('LX-PCH-SHIELD', 14, 70);
  } else {
    g.fillStyle = '#9aa2ad';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(30,34,40,0.85)';
    for (let y = 8; y < 120; y += 12)
      for (let x = 8; x < 120; x += 12) {
        g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
      }
    g.fillStyle = 'rgba(60,66,74,0.9)';
    g.font = 'bold 13px monospace';
    g.fillText('LX-PCH-SHIELD', 14, 70);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  if (dark) _ventTexDark = tex; else _ventTex = tex;
  return tex;
}

LX.models.boardDetail.shieldCan = function (mats, cx, cz, w, d, h) {
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  // 顶面:深色金属冲压网(白点阵在暗板上会被读成"打孔透明膜")
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.014, d),
    MBD.mat(0x33383f, { map: ventTexture(true), metalness: 0.7, roughness: 0.5, roughnessMap: LX.textures.grain() }));
  /* 顶盖必须落在四壁顶端(0.052 + h)。旧值 top.position.y = h(0.030) 比壁顶低 2.2mm,
   * 整个罩子被读成"挂在板下的薄片",也是主板组高度虚高的来源之一。 */
  top.position.y = 0.052 + h;
  // 四壁(薄金属折弯)
  const mkWall = (ww, dd, lx, lz) => {
    const wall = LX.geo.rbox(ww, h, dd, mats.shieldDark, 0.004, 1);
    wall.position.set(lx, h / 2 + 0.052, lz);
    g.add(wall);
  };
  mkWall(w, 0.012, 0, -d / 2);
  mkWall(w, 0.012, 0, d / 2);
  mkWall(0.012, d, -w / 2, 0);
  mkWall(0.012, d, w / 2, 0);
  // 折弯加强棱(顶部两条凸筋)
  for (const zz of [-d * 0.22, d * 0.22]) {
    const rib = LX.geo.rbox(w * 0.94, 0.008, 0.02, mats.shieldDark, 0.002, 1);
    rib.position.set(0, 0.052 + h + 0.008, zz);
    g.add(rib);
  }
  g.add(top);
  return g;
};

/* ---------- 3. FFC/ZIF 排线座 + 实体排线 ---------- */
LX.models.boardDetail.ffcConnector = function (mats, x, z, rotY, cableTo) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  /* 座体落在板面(0.057)之上:本体 3mm、锁扣打开后总高 ~4mm。
   * 旧值 body(高 4.5mm)中心在 0.045 → 一半埋进 PCB、锁扣顶到 0.11。 */
  const body = LX.geo.rbox(0.26, 0.030, 0.09, mats.blackConn, 0.004, 1);
  body.position.y = 0.072;
  // 翻盖锁扣(打开状态,斜立)
  const latch = LX.geo.rbox(0.24, 0.010, 0.07, mats.latch, 0.003, 1);
  latch.position.set(0, 0.090, -0.026);
  latch.rotation.x = -1.15;
  // 金手指引出口
  const slot = LX.geo.rbox(0.22, 0.008, 0.02, mats.gold, 0, 1);
  slot.position.set(0, 0.074, 0.044);
  g.add(body, latch, slot);

  // 实体排线:扁带从座内沿 -z(板内方向)弯出并铺到目标点(cableTo 为组内局部坐标)
  if (cableTo) {
    const from = new THREE.Vector3(0, 0.062, 0.048);
    const mid1 = new THREE.Vector3().lerpVectors(from, cableTo, 0.35);
    mid1.y += 0.1;                                         // 抬起弧度
    const mid2 = new THREE.Vector3().lerpVectors(from, cableTo, 0.75);
    mid2.y += 0.02;
    const curve = new THREE.CatmullRomCurve3([from, mid1, mid2, cableTo.clone()]);
    const ribbon = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.026, 4, false),
      mats.ribbon);
    ribbon.scale.y = 0.3;                                  // 压扁成带状
    g.add(ribbon);
    // 排线端头(黑色加强片)
    const tip = LX.geo.rbox(0.05, 0.014, 0.08, mats.blackConn, 0.003, 1);
    tip.position.copy(cableTo).setY(0.058);
    g.add(tip);
  }
  return g;
};

/* ---------- 4. 风扇 4-pin 供电座 ---------- */
LX.models.boardDetail.fanHeader = function (mats, x, z) {
  const g = new THREE.Group();
  /* 低矮型板对线座:原实现总高 6mm(引脚顶 0.1175),比 C 壳内面 0.104 高 1.35mm,
   * 也是主板组"翻不过来"的几个卡点之一。真机风扇座是 2–3mm 的低座。 */
  const body = LX.geo.rbox(0.13, 0.030, 0.075, mats.whiteConn, 0.004, 1);
  body.position.set(x, 0.070, z);
  // 防呆缺口(前壁凹槽)
  const notch = LX.geo.rbox(0.03, 0.016, 0.014, MBD.mat(0x0d1117), 0, 1);
  notch.position.set(x - 0.028, 0.080, z);
  // 4 根引脚
  const pinT = [];
  for (let i = 0; i < 4; i++)
    pinT.push({ p: [x - 0.045 + i * 0.03, 0.094, z], r: [0, 0, 0] });
  const pins = LX.instanced.build(new THREE.BoxGeometry(0.008, 0.026, 0.008), mats.gold, pinT);
  // 线缆一小段(通向风扇方向)
  const wire = LX.geo.rbox(0.09, 0.014, 0.02, MBD.mat(0x1c2026), 0.004, 1);
  wire.position.set(x - 0.07, 0.090, z - 0.03);
  wire.rotation.y = 0.5;
  g.add(body, notch, pins, wire);
  return g;
};

/* ---------- 5. USB 内部 9-pin 双排针座 ---------- */
LX.models.boardDetail.usbHeader = function (mats, x, z) {
  const g = new THREE.Group();
  const body = LX.geo.rbox(0.2, 0.075, 0.075, mats.blackConn, 0.005, 1);
  body.position.set(x, 0.075, z);
  // 双排 4+5 针
  const pinT = [];
  for (let i = 0; i < 4; i++) {
    pinT.push({ p: [x - 0.06 + i * 0.04, 0.135, z - 0.018], r: [0, 0, 0] });
    if (i < 3 || true) pinT.push({ p: [x - 0.06 + i * 0.04, 0.135, z + 0.018], r: [0, 0, 0] });
  }
  const pins = LX.instanced.build(new THREE.BoxGeometry(0.007, 0.05, 0.007), mats.blackConn, pinT);
  // 防呆缺口(角落被削掉的感觉:斜面块)
  const key = LX.geo.rbox(0.03, 0.02, 0.02, mats.blackConn, 0, 1);
  key.position.set(x + 0.08, 0.128, z + 0.018);
  g.add(body, pins, key);
  return g;
};

/* ---------- 6. CR2032 纽扣电池 + 卡扣座 ---------- */
LX.models.boardDetail.coinCell = function (mats, x, z) {
  const g = new THREE.Group();
  // 座(正负弹片)
  const seat = LX.geo.rbox(0.24, 0.012, 0.24, mats.holder, 0.004, 1);
  seat.position.set(x, 0.056, z);
  // 正极弹片(环形爪)
  const claw = new THREE.Mesh(new THREE.TorusGeometry(0.093, 0.012, 8, 24, Math.PI * 1.35), mats.holder);
  claw.rotation.x = Math.PI / 2;
  claw.position.set(x, 0.085, z);
  claw.rotation.z = 0.4;
  // 负极簧片(底部弯片)
  const spring = LX.geo.rbox(0.18, 0.01, 0.06, mats.holder, 0.003, 1);
  spring.position.set(x + 0.12, 0.068, z + 0.1);
  spring.rotation.y = 0.5;
  // 电芯本体
  const cell = LX.geo.cyl(0.1, 0.026, mats.coinCell, 28);
  cell.position.set(x, 0.088, z);
  // 刻字(绒面顶面)
  const cellTop = LX.geo.cyl(0.095, 0.002, MBD.mat(0xc8ced6, { metalness: 0.9, roughness: 0.3 }), 28);
  cellTop.position.set(x, 0.102, z);
  g.add(seat, claw, spring, cell, cellTop);
  return g;
};

/* ---------- 7. 测试点焊盘阵列 ---------- */
LX.models.boardDetail.testPads = function (mats, x, z, cols, rows) {
  const g = new THREE.Group();
  const padT = LX.instanced.jitterGrid({
    from: [x, 0.0515, z], step: [0.055, 0, 0.055],
    cols: cols, rows: rows,
    jitterP: 0.002, jitterR: 0, scaleRange: [0.95, 1.05], seed: 210,
  });
  g.add(LX.instanced.build(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 10), mats.gold, padT));
  return g;
};

/* ---------- 8. 状态 LED 组(呼吸动画) ---------- */
LX.models.boardDetail.ledCluster = function (mats, x, z) {
  const g = new THREE.Group();
  const mk = (mat, dx) => {
    const led = LX.geo.rbox(0.028, 0.012, 0.016, mat, 0.002, 1);
    led.position.set(x + dx, 0.058, z);
    g.add(led);
    return led;
  };
  mk(mats.ledPower, -0.05);
  mk(mats.ledCharge, 0);
  mk(mats.ledCaps, 0.05);
  // 丝印标注点
  for (const dx of [-0.05, 0, 0.05]) {
    const dot = LX.geo.cyl(0.006, 0.0015, mats.silk, 8);
    dot.position.set(x + dx, 0.0525, z - 0.02);
    g.add(dot);
  }
  return g;
};

/* ---------- 9. 电解电容组 ---------- */
LX.models.boardDetail.electrolytics = function (mats, x, z, n) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const cap = new THREE.Group();
    const body = LX.geo.cyl(0.028, 0.075, MBD.mat(0x2b3a5a, { metalness: 0.35, roughness: 0.4 }), 16);
    body.position.y = 0.0375;
    // 顶部 K 字防爆槽
    const rim = LX.geo.cyl(0.022, 0.003, MBD.mat(0x8a94a8, { metalness: 0.7, roughness: 0.35 }), 14);
    rim.position.y = 0.076;
    const slotL = LX.geo.rbox(0.05, 0.003, 0.008, MBD.mat(0x101318), 0, 1);
    slotL.position.y = 0.079;
    const slotS = LX.geo.rbox(0.008, 0.003, 0.05, MBD.mat(0x101318), 0, 1);
    slotS.position.y = 0.079;
    // 底部两只焊脚
    for (const px of [-0.012, 0.012]) {
      const leg = LX.geo.rbox(0.008, 0.012, 0.008, mats.gold, 0, 1);
      leg.position.set(px, 0.006, 0);
      cap.add(leg);
    }
    cap.add(body, rim, slotL, slotS);
    cap.position.set(x + i * 0.075, 0.05, z + (i % 2) * 0.05);
    g.add(cap);
  }
  return g;
};

/* ---------- 10. 散热硅脂垫(CPU/GPU 触点) ---------- */
LX.models.boardDetail.thermalPads = function (mats, spots) {
  const g = new THREE.Group();
  for (const [x, z, w, d] of spots) {
    const pad = LX.geo.rbox(w, 0.008, d, mats.padGray, 0.004, 1);
    pad.position.set(x, 0.092, z);
    g.add(pad);
  }
  return g;
};

/* ---------- 11. 排针测试环(示波器钩点) ---------- */
LX.models.boardDetail.testLoops = function (mats, x, z) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 16), mats.gold);
    loop.position.set(x + i * 0.06, 0.07, z);
    loop.rotation.y = Math.PI / 2;
    const stem = LX.geo.rbox(0.008, 0.02, 0.008, mats.gold, 0, 1);
    stem.position.set(x + i * 0.06, 0.055, z);
    g.add(loop, stem);
  }
  return g;
};

/* ---------- 12. 板边认证丝印标签(FCC/CE/回收) ---------- */
let _certTex = null;
function certTexture() {
  if (_certTex) return _certTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#e8eaee';
  g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#14171c';
  g.font = 'bold 22px monospace';
  g.fillText('LX-MB REV 2.1', 14, 30);
  g.font = '16px monospace';
  g.fillText('FCC ID: 2ALX-X210', 14, 56);
  g.fillText('CE Ⓡ ♻  94V-0', 14, 80);
  // 回收标(简笔)
  g.strokeStyle = '#14171c';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(214, 60); g.lineTo(226, 42); g.lineTo(238, 60); g.closePath();
  g.stroke();
  _certTex = new THREE.CanvasTexture(c);
  _certTex.encoding = THREE.sRGBEncoding;
  return _certTex;
}

LX.models.boardDetail.certLabel = function (mats, x, z, rotY) {
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.165),
    MBD.mat(0xffffff, { map: certTexture(), roughness: 0.5 }));
  lab.rotation.x = -Math.PI / 2;
  lab.rotation.z = rotY || 0;
  lab.position.set(x, 0.0525, z);
  return lab;
};

/* ============================================================
 * 组合:一次性把全部细节挂到主板组上
 * ============================================================ */
LX.models.boardDetail.buildAll = function (mats) {
  const g = new THREE.Group();

  /* 本轮按"无依据不添加"原则剔除:
   * - CPU LGA 插槽骨架 + 拉杆(1355U 为 FCBGA 焊接)
   * - USB 内部 9-pin 针座(该机没有,属台式机主板特征)
   * - CR2032 纽扣电池(RTC 形式未证实)
   * - 电解电容组(该机供电用聚合物电容,板上已有)
   * - FCC/CE 认证标签贴纸(不能伪造认证信息) */

  // 1 无线模组屏蔽罩(板载 Wi-Fi 模组的金属罩,带冲压网孔)
  g.add(LX.models.boardDetail.shieldCan(mats, -1.04, -0.24, 0.22, 0.18, 0.030));

  // 2 FFC 排线座 ×2:显示排线(后缘→铰链)/ 键盘排线(前缘)
  g.add(LX.models.boardDetail.ffcConnector(mats, -0.35, -0.46, 0,
    new THREE.Vector3(0, 0.06, -0.10), '显示排线'));
  g.add(LX.models.boardDetail.ffcConnector(mats, 0.30, 0.60, 0,
    new THREE.Vector3(0, 0.06, 0.04), '键盘排线'));

  // 3 风扇 4-pin 座(右缘,靠后)
  g.add(LX.models.boardDetail.fanHeader(mats, 1.34, -0.10));

  // 4 测试点阵列(右前)
  g.add(LX.models.boardDetail.testPads(mats, 1.24, 0.34, 4, 2));

  // 5 状态 LED 组(左前缘:电源/充电/硬盘)
  g.add(LX.models.boardDetail.ledCluster(mats, -1.32, 0.36));

  // 6 导热垫:CPU 裸片与冷板之间(只有 CPU 有冷板)
  g.add(LX.models.boardDetail.thermalPads(mats, [
    [0, -0.08, 0.20, 0.14],
  ]));

  // 7 测试环(左后,示波器钩点)
  g.add(LX.models.boardDetail.testLoops(mats, -1.30, -0.10));

  /* ----- 装配校准:把细节件压回板面到 C 壳内面之间 -----
   * 这几件是按"板面 = y0"的旧约定摆的,实测有挂到盖板上(测试点 y≈0、
   * 风扇座 -0.013)或顶到 C 壳内面(排线座 0.109)的。这里统一按 y 裁进
   * [0.052, 0.098] —— 只动 y,不动 x/z,位置语义不变。 */
  {
    const tLo = 0.052, tHi = 0.098;
    const b = new THREE.Box3();
    for (const c of g.children) {
      b.setFromObject(c);
      if (b.isEmpty()) continue;
      const lo = b.min.y, hi = b.max.y;
      if (lo >= tLo - 0.002 && hi <= tHi + 0.002) continue;
      const h = Math.max(hi - lo, 1e-4);
      if (h > tHi - tLo) { c.scale.y *= (tHi - tLo) / h; c.updateMatrixWorld(true); b.setFromObject(c); }
      c.position.y += tLo - b.min.y;
      c.updateMatrixWorld(true);
    }
  }

  /* ----- 微动画:电源 LED 呼吸 / 充电 LED 快闪 ----- */
  g.userData.tick = (dt, t) => {
    mats.ledPower.emissiveIntensity = 1.4 + Math.sin(t * 2.2) * 0.5;
    mats.ledCharge.emissiveIntensity = Math.sin(t * 5.5) > 0 ? 1.5 : 0.25;
    mats.ledCaps.emissiveIntensity = 1.0;
  };

  return g;
};
