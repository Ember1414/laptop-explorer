/* ============================================================
 * models/mainboard/boardDetail2.js — 主板细节层二期(真实感深化)
 *
 * 在 boardDetail 一期之上追加"以前完全省略"的制造级细节:
 *   A  实体 3D 铜走线:CPU→VRM→PCH 的凸起敷铜线束(圆管扫掠,
 *      非贴图),走线按真实布线规则(横向/纵向/45° 拐角)
 *   B  过孔阵列:走线拐点处的金属化小孔(InstancedMesh)
 *   C  芯片激光刻字:每颗主要芯片顶面印型号(独立 CanvasTexture)
 *   D  DrMOS 真实封装:VRM 用引脚朝下的 QFN 封装替代简单方块
 *   E  贴片保险丝(玻璃管 + 金属帽)与 ESD 防护二极管
 *   F  32.768kHz 时钟晶振(金属圆柱壳)
 *   G  十字沉头螺丝(真实十字槽几何,InstancedMesh 双层)
 *   H  音频隔离区:Codec 周围的 DuMo 内衬 + 耳机走线
 *   I  螺柱 hex standoff(六角铜柱)
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.boardDetail2 = {};

const MB2 = LX.materials;

function mkDetail2Mats() {
  return {
    trace: MB2.mat(0xc9973a, { metalness: 0.9, roughness: 0.32 }),       // 敷铜走线
    via: MB2.mat(0x8a6a30, { metalness: 0.85, roughness: 0.35 }),        // 过孔
    chipTop: MB2.mat(0x101318, { metalness: 0.4, roughness: 0.35 }),
    qfn: MB2.mat(0x1b1e24, { metalness: 0.45, roughness: 0.4 }),
    fuseGlass: new THREE.MeshPhysicalMaterial({
      color: 0xc8d4dc, transparent: true, opacity: 0.5, roughness: 0.05,
      clearcoat: 1, metalness: 0,
    }),
    fuseCap: MB2.mat(0xb9bec6, { metalness: 0.9, roughness: 0.25 }),
    esd: MB2.mat(0x2a2e35, { metalness: 0.4, roughness: 0.45 }),
    xtal: MB2.mat(0x8a94a2, { metalness: 0.9, roughness: 0.25 }),
    screw: MB2.mat(0x9aa2ad, { metalness: 0.92, roughness: 0.28 }),
    standoff: MB2.mat(0xc9a227, { metalness: 0.9, roughness: 0.3 }),
    liner: MB2.mat(0x11161d, { roughness: 0.8 }),
  };
}

/* ---------- A. 实体铜走线(圆管扫掠,正交 + 45° 布线) ---------- */
/**
 * routeTrace 生成一条直角布线:起点 → 拐点序列 → 终点,
 * 每段用 BoxGeometry(扁铜),拐点处补小方块。
 * @param {Array<[number,number]>} pts x-z 平面折线点
 */
function traceMesh(pts, mats, width = 0.014, thick = 0.004) {
  const g = new THREE.Group();
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-4) continue;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, thick, width), mats.trace);
    seg.position.set((x0 + x1) / 2, 0.0535, (z0 + z1) / 2);
    seg.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    g.add(seg);
  }
  return g;
}

/* 三相供电走线:VRM 电感排 → CPU 每相(真实主板 CPU 旁的密集供电) */
LX.models.boardDetail2.vrmTraces = function (mats) {
  const g = new THREE.Group();
  // F1 坐标:CPU (0,-0.09);VRM 电感在 (0.95..1.15, 0.05) 一排
  const phases = [0.95, 1.05, 1.15];
  for (let i = 0; i < phases.length; i++) {
    const px = phases[i];
    // 电感 → MOSFET → CPU 核心供电点(两级 90° 拐角)
    g.add(traceMesh([
      [px, 0.02], [px, -0.02], [0.2, -0.02], [0.2, -0.05],
    ], mats));
    // 电感 → 低侧 → 地
    g.add(traceMesh([
      [px, 0.09], [px, 0.12], [0.28, 0.12], [0.28, 0.06],
    ], mats));
  }
  // CPU → PCH 的 DMI 总线(一组平行粗线)
  for (let i = 0; i < 4; i++) {
    g.add(traceMesh([
      [0.12 + i * 0.03, -0.02], [0.3 + i * 0.03, -0.02], [0.3 + i * 0.03, 0.08],
    ], mats, 0.016));
  }
  // PCH → 音频 Codec 的 I2S 走线(向左)
  for (let i = 0; i < 3; i++) {
    g.add(traceMesh([
      [0.3, 0.18 + i * 0.03], [0.1, 0.18 + i * 0.03], [0.1, 0.28], [-1.14, 0.28], [-1.14, 0.26],
    ], mats, 0.01));
  }
  // 过孔:随机分布的金属化孔(避开风扇缺口 z<-0.14 & |x|>0.66)
  const viaT = [];
  const rr = LX.textures.random(70);
  for (let i = 0; i < 60; i++) {
    const vx = -1.35 + rr() * 2.7, vz = 0.0 + rr() * 0.6;
    viaT.push({
      p: [vx, 0.0515, vz],
      r: [0, 0, 0],
      s: 0.8 + rr() * 0.4,
    });
  }
  g.add(LX.instanced.build(new THREE.CylinderGeometry(0.007, 0.007, 0.003, 8), mats.via, viaT));
  return g;
};

/* ---------- C. 芯片激光刻字 ---------- */
function chipTopText(text, sub, W = 256, H = 128) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#14171c';
  g.fillRect(0, 0, W, H);
  // 激光蚀刻的浅灰字 + 小 logo 点阵
  g.fillStyle = 'rgba(150,158,170,0.95)';
  g.font = 'bold 30px monospace';
  g.fillText(text, 18, 52);
  g.font = '19px monospace';
  g.fillStyle = 'rgba(120,130,145,0.9)';
  g.fillText(sub, 18, 84);
  // 晶圆方向标记(圆点)
  g.beginPath(); g.arc(W - 26, H - 26, 7, 0, 7); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

/** 给芯片顶面加激光刻字面(覆盖一层带贴图的薄面) */
LX.models.boardDetail2.chipLabel = function (x, y, z, w, d, text, sub, rotY) {
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
    MB2.mat(0xffffff, { map: chipTopText(text, sub), roughness: 0.35, metalness: 0.4 }));
  face.rotation.x = -Math.PI / 2;
  face.rotation.z = rotY || 0;
  face.position.set(x, y, z);
  return face;
};

/* ---------- D. DrMOS 真实封装(QFN:体 + 四侧翼引脚) ---------- */
LX.models.boardDetail2.drMOS = function (mats, x, z, rotY) {
  const g = new THREE.Group();
  const body = LX.geo.rbox(0.075, 0.035, 0.075, mats.qfn, 0.006, 1);
  body.position.y = 0.0725;
  // 四侧翼引脚((each side 3)
  const pinT = [];
  for (let side = 0; side < 4; side++)
    for (let i = 0; i < 3; i++) {
      const off = -0.02 + i * 0.02;
      const p = { p: [0, 0.058, 0], r: [0, side * Math.PI / 2, 0] };
      if (side === 0) p.p = [off, 0.058, 0.045];
      if (side === 1) p.p = [0.045, 0.058, off];
      if (side === 2) p.p = [off, 0.058, -0.045];
      if (side === 3) p.p = [-0.045, 0.058, off];
      pinT.push(p);
    }
  const pins = LX.instanced.build(new THREE.BoxGeometry(0.016, 0.008, 0.012), mats.gold, pinT);
  // 顶面:只有 1 脚方向点(型号未核对,不印字)
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.005, 10), MB2.mat(0xb9c0c8, { roughness: 0.4, metalness: 0.5 }));
  dot.rotation.x = -Math.PI / 2;
  dot.position.set(-0.026, 0.0905, -0.026);
  g.add(body, pins, dot);
  g.position.set(x, 0, z);
  if (rotY) g.rotation.y = rotY;
  return g;
};

/* ---------- E. 贴片保险丝(玻璃管)与 ESD 二极管 ---------- */
LX.models.boardDetail2.fuse = function (mats, x, z) {
  const g = new THREE.Group();
  // 玻璃管
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.085, 14), mats.fuseGlass);
  tube.rotation.z = Math.PI / 2;
  tube.position.set(x, 0.062, z);
  // 内部熔丝(波浪细丝)
  const filGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(x - 0.03, 0.062, z),
      new THREE.Vector3(x - 0.015, 0.057, z),
      new THREE.Vector3(x, 0.062, z),
      new THREE.Vector3(x + 0.015, 0.057, z),
      new THREE.Vector3(x + 0.03, 0.062, z),
    ]), 20, 0.003, 6, false);
  const wire = new THREE.Mesh(filGeo, MB2.mat(0x9a7040, { metalness: 0.8, roughness: 0.35 }));
  // 两端金属帽
  for (const sx of [-0.048, 0.048]) {
    const capC = LX.geo.cyl(0.02, 0.012, mats.fuseCap, 14);
    capC.rotation.z = Math.PI / 2;
    capC.position.set(x + sx, 0.062, z);
    g.add(capC);
  }
  g.add(tube, wire);
  return g;
};

LX.models.boardDetail2.esdDiode = function (mats, x, z) {
  const g = new THREE.Group();
  const body = LX.geo.rbox(0.045, 0.016, 0.03, mats.esd, 0.004, 1);
  body.position.set(x, 0.058, z);
  // 阴极标记条
  const mark = LX.geo.rbox(0.006, 0.018, 0.032, mats.gold, 0, 1);
  mark.position.set(x - 0.012, 0.058, z);
  g.add(body, mark);
  return g;
};

/* ---------- F. 32.768kHz 时钟晶振 ---------- */
LX.models.boardDetail2.xtal = function (mats, x, z) {
  const g = new THREE.Group();
  const shell = LX.geo.cyl(0.02, 0.05, mats.xtal, 16);
  shell.position.set(x, 0.065, z);
  // 圆柱面滚字(简化:顶部刻点)
  const dot = LX.geo.cyl(0.008, 0.002, MB2.mat(0x14171c), 8);
  dot.position.set(x, 0.091, z);
  g.add(shell, dot);
  return g;
};

/* ---------- G. 十字沉头螺丝(真实十字槽) ---------- */
LX.models.boardDetail2.phillipsScrews = function (mats, spots) {
  const g = new THREE.Group();
  const headGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.012, 16);
  const headMat = mats.screw;
  const slotMat = MB2.mat(0x14171c, { metalness: 0.5, roughness: 0.4 });
  const headT = [], slotT = [];
  const rnd = LX.textures.random(240);
  for (const [x, z] of spots) {
    const ry = rnd() * Math.PI;
    headT.push({ p: [x, 0.054, z], r: [0, ry, 0] });
    slotT.push({ p: [x, 0.0595, z], r: [0, ry, 0] });
  }
  g.add(LX.instanced.build(headGeo, headMat, headT));
  // 十字槽:两片交叉薄片(随头一起转)
  for (let i = 0; i < headT.length; i++) {
    const t = headT[i];
    for (const rz of [0, Math.PI / 2]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.004, 0.006), slotMat);
      s.position.set(t.p[0], 0.0605, t.p[2]);
      s.rotation.y = t.r[1] + rz;
      g.add(s);
    }
  }
  return g;
};

/* ---------- H. 音频隔离区(Codec 周围内衬 + 耳机走线) ---------- */
LX.models.boardDetail2.audioZone = function (mats, x, z) {
  const g = new THREE.Group();
  // 内衬(挖空的隔音框)
  const liner = LX.geo.rbox(0.5, 0.012, 0.42, mats.liner, 0.004, 1);
  liner.position.set(x, 0.054, z);
  g.add(liner);
  // 耳机走线:Codec → 板边耳机孔方向
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x + 0.1, 0.058, z - 0.05),
    new THREE.Vector3(x + 0.2, 0.06, z - 0.12),
    new THREE.Vector3(x + 0.24, 0.06, z - 0.05),
    new THREE.Vector3(x + 0.24, 0.06, z + 0.12),
  ]);
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.008, 6, false),
    MB2.mat(0xd8c26a, { metalness: 0.5, roughness: 0.4 }));
  g.add(wire);
  return g;
};

/* ---------- I. 六角铜柱 standoff ---------- */
LX.models.boardDetail2.hexStandoff = function (mats, x, z) {
  const g = new THREE.Group();
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 6), mats.standoff);
  hex.position.set(x, 0.075, z);
  const hole = LX.geo.cyl(0.012, 0.05, MBD.mat(0x14171c), 10);
  hole.position.set(x, 0.075, z);
  g.add(hex, hole);
  return g;
};

/* ============================================================
 * 组合:全部二期细节挂到主板
 * ============================================================ */
LX.models.boardDetail2.buildAll = function (mats) {
  const g = new THREE.Group();

  /* 退役说明(ROUND3_PCB_REPLICATION_SPEC §11 / §15):
   * - vrmTraces:把 1.4mm 宽 × 0.4mm 高的实体"铜管"浮在板上,且过孔为随机撒点,
   *   与真实阻焊下细铜形不符 → 删除。线路改由 data/pcbLayout.js 的矢量数据
   *   烘焙进板面贴图(线宽按 mm)。
   * - chipLabel:虚拟型号字码(LXC-1355U / LXG-4600 / GPU 4GB / LX-PCH)→ 删除,
   *   任何型号未核对前不印在实物上。
   * - audioZone:虚构的"音频隔离金线区"内衬 → 删除。 */

  // A DrMOS(VRM 区,避开风扇缺口):QFN 封装,四侧翼引脚;顶面不印虚构型号
  g.add(LX.models.boardDetail2.drMOS(mats, 0.85, 0.48));
  g.add(LX.models.boardDetail2.drMOS(mats, 1.0, 0.48));
  g.add(LX.models.boardDetail2.drMOS(mats, 1.15, 0.48));

  // B 保险丝 + ESD(充电入口,左缘)
  g.add(LX.models.boardDetail2.fuse(mats, -1.1, 0.18));
  g.add(LX.models.boardDetail2.esdDiode(mats, -1.1, 0.06));
  g.add(LX.models.boardDetail2.esdDiode(mats, -1.02, 0.06));

  // C 时钟晶振(靠 CPU 一侧)
  g.add(LX.models.boardDetail2.xtal(mats, 0.30, 0.20));

  // D 十字螺丝(安装孔位,与板安装孔一致)
  g.add(LX.models.boardDetail2.phillipsScrews(mats, [
    [-1.4, -0.43], [1.4, -0.43], [-1.4, 0.43], [1.4, 0.43], [-0.45, -0.45], [0.95, 0.45],
  ]));

  // E 六角铜柱(安装孔位 ×2)
  g.add(LX.models.boardDetail2.hexStandoff(mats, -1.4, -0.43));
  g.add(LX.models.boardDetail2.hexStandoff(mats, -1.4, 0.43));

  return g;
};
