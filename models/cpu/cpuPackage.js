/* ============================================================
 * models/cpu/cpuPackage.js — CPU 封装(FCBGA,参考 i7-1355U 类 U 系列)
 * 基板(墨绿 PCB)+ 顶面 IHS 焊接顶盖(胶缝填角)+ 激光蚀刻文字、
 * 底面 BGA 焊球(翻转/边缘可见)、硅 die(掀盖=结构解释动画)。
 * 掀盖动画契约:group.userData.tick(dt, t),t≈0.35s 后 IHS 升起悬停。
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.cpu = {};

const MCP = LX.materials;

/* ---------- 硅 die 纹理:规则晶体管网格 + 功能分区 ---------- */
let _die = null;
LX.models.cpu.dieTexture = function () {
  if (_die) return _die;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = LX.textures.random(11);
  // 硅 base
  g.fillStyle = '#101319';
  g.fillRect(0, 0, S, S);
  // 功能分区(核心/缓存/IO,不同色 tint)
  const zones = [
    [40, 40, 260, 260, '#182a3c'],   // 核心 0
    [310, 40, 160, 260, '#1c2f4a'],  // 核心 1
    [40, 310, 430, 150, '#232040'],  // LLC 缓存
    [310, 40, 160, 100, '#1c3038'],  // GPU
  ];
  for (const [x, y, w, h, col] of zones) {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(200,220,255,0.25)';
    g.strokeRect(x, y, w, h);
  }
  // 规则晶体管微网格:密集平行线两方向叠加(规律、重复,与随机走线截然不同)
  for (const [x, y, w, h] of zones) {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.strokeStyle = 'rgba(120,180,255,0.20)';
    g.lineWidth = 1;
    for (let i = x; i < x + w; i += 4) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke(); }
    g.strokeStyle = 'rgba(160,140,255,0.14)';
    for (let j = y; j < y + h; j += 4) { g.beginPath(); g.moveTo(x, j); g.lineTo(x + w, j); g.stroke(); }
    // 单元重复图案:每 24px 一个小单元块
    for (let i = x; i < x + w - 20; i += 24)
      for (let j = y; j < y + h - 20; j += 24) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(140,190,255,0.16)' : 'rgba(190,150,255,0.13)';
        g.fillRect(i + 3, j + 3, 18, 18);
      }
    g.restore();
  }
  // 分区间总线(细金线束)
  g.strokeStyle = 'rgba(222,180,96,0.8)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    g.moveTo(300 + rnd() * 4, 40 + rnd() * 300);
    g.lineTo(310, 310 + rnd() * 140);
    g.stroke();
  }
  _die = new THREE.CanvasTexture(c);
  _die.encoding = THREE.sRGBEncoding;
  return _die;
};

/* ---------- 封装模型(主板上的入口与独立节点共用) ----------
 * 13 代 U 系列是 **FCBGA1744 焊接封装**:基板 + 金属加强框 + 裸露硅片 + 底填胶,
 * 没有 IHS 顶盖可掀、没有 LGA 插槽、没有压杆(旧模型的插槽框/拉杆与可掀 IHS
 * 属于虚构结构,已删除 —— ROUND3_MECHANICAL_SPEC §11 / W20)。
 * 尺寸按封装手册的"同级别"取 35×24mm;精确封装外形需同板资料(登记 C)。
 * 独立节点用放大版(S=1,单位=cm 级),主板用 buildBGA(scale)。 */
LX.models.cpu.package = function (opts = {}) {
  const g = new THREE.Group();
  const W = 1.6, D = 1.1;              // 放大版基板(对应 35×24mm 的比例)
  const sub = 0.05;                    // 基板厚
  const rnd = LX.textures.random(50);

  // 封装基板(深色 BT 树脂 + 表面细走线)
  const substrate = LX.geo.rbox(W, sub, D,
    MCP.mat(0x141a1c, { metalness: 0.15, roughness: 0.55, roughnessMap: LX.textures.grain() }), 0.008, 2);
  substrate.position.y = sub / 2;
  g.add(substrate);

  // 底面 BGA 焊球:沿四边可见一排(球阵藏在底面,侧视只露边缘)
  const ballT = [];
  for (let i = 0; i < 14; i++) {
    const t = -W / 2 + 0.07 + i * ((W - 0.14) / 13);
    ballT.push({ p: [t, 0.004, -D / 2 + 0.05], r: [0, 0, 0] });
    ballT.push({ p: [t, 0.004, D / 2 - 0.05], r: [0, 0, 0] });
  }
  for (let i = 0; i < 9; i++) {
    const t = -D / 2 + 0.07 + i * ((D - 0.14) / 8);
    ballT.push({ p: [-W / 2 + 0.05, 0.004, t], r: [0, 0, 0] });
    ballT.push({ p: [W / 2 - 0.05, 0.004, t], r: [0, 0, 0] });
  }
  g.add(LX.instanced.build(new THREE.SphereGeometry(0.017, 8, 6),
    MCP.mat(0xc9a227, { metalness: 0.95, roughness: 0.28 }), ballT));

  /* 金属加强框(stiffener):围住硅片开口的四条框边(不是四根独立的棍)。
   * 旧实现的数组解构写错(把 x 偏移当成了深度),长出两根伸出基板外的长条。 */
  const stiffMat = MCP.mat(0x8d949c, { metalness: 0.9, roughness: 0.34 });
  const dieW = 0.62, dieD = 0.44;
  const railD = (D - dieD) / 2 - 0.03;     // 前后梁深度
  const railW = (W - dieW) / 2 - 0.03;     // 左右梁宽度
  const bars = [
    [W * 0.92, railD, 0, -(dieD / 2 + railD / 2)],   // 后
    [W * 0.92, railD, 0, (dieD / 2 + railD / 2)],    // 前
    [railW, dieD + 0.06, -(dieW / 2 + railW / 2), 0],
    [railW, dieD + 0.06, (dieW / 2 + railW / 2), 0],
  ];
  for (const [bw, bd, lx, lz] of bars) {
    const bar = LX.geo.rbox(bw, 0.028, bd, stiffMat, 0.004, 1);
    bar.position.set(lx, sub + 0.014, lz);
    g.add(bar);
  }

  // 裸露硅片:上面用 die 纹理(教学功能分区,标注为示意)
  const die = LX.geo.rbox(dieW, 0.02, dieD,
    MCP.mat(0xffffff, {
      map: LX.models.cpu.dieTexture(), metalness: 0.35, roughness: 0.22,
      emissive: 0x1a2a3c, emissiveIntensity: 0.25,
    }), 0.004, 1);
  die.position.y = sub + 0.012;
  die.name = 'pipeline'; // 裸片 = 流水线子节点入口
  g.add(die);

  // 底填胶(underfill):die 四周一圈深色胶,边缘自然外溢
  const ufMat = MCP.mat(0x2a2118, { metalness: 0.05, roughness: 0.85 });
  for (const [ux, uz, uw, ud] of [
    [0, -dieD / 2 - 0.008, dieW + 0.03, 0.018],
    [0, dieD / 2 + 0.008, dieW + 0.03, 0.018],
    [-dieW / 2 - 0.008, 0, 0.018, dieD + 0.03],
    [dieW / 2 + 0.008, 0, 0.018, dieD + 0.03],
  ]) {
    const uf = LX.geo.rbox(uw, 0.012, ud, ufMat, 0.005, 1);
    uf.position.set(ux, sub + 0.004, uz);
    g.add(uf);
  }

  // 基板表面贴片电容(封装内去耦):两排
  const smd = MCP.mat(0x2b2f36, { metalness: 0.5, roughness: 0.45 });
  for (const sz of [-D * 0.36, D * 0.36]) {
    const arr = LX.instanced.jitterGrid({
      from: [-W * 0.36, sub + 0.004, sz], step: [0.14, 0, 0], cols: 5, rows: 1,
      jitterP: 0.004, jitterR: 0.06, scaleRange: [0.92, 1.06], seed: 12,
    });
    g.add(LX.instanced.build(new THREE.BoxGeometry(0.06, 0.012, 0.03), smd, arr));
  }

  // 基板边缘金焊盘(封装边缘的可焊侧壁,不是整圈金线)
  const edgeT = [];
  for (let i = 0; i < 12; i++) {
    const t = -W / 2 + 0.09 + i * ((W - 0.18) / 11);
    edgeT.push({ p: [t, sub * 0.5, -D / 2 + 0.008], r: [0, 0, 0] });
    edgeT.push({ p: [t, sub * 0.5, D / 2 - 0.008], r: [0, 0, 0] });
  }
  g.add(LX.instanced.build(new THREE.BoxGeometry(0.035, 0.008, 0.012),
    MCP.mat(0xc9a227, { metalness: 0.9, roughness: 0.3 }), edgeT));

  // 教学可见度:没有任何自动掀盖/自动脱离动画(焊接件不可拆)
  g.userData.noTeardown = true;
  void rnd;
  return g;
};

/* ---------- 裸片上的教学区域标记 ----------
 * 用途:核显(gpu)与平台 I/O(chipset)都在同一封装内,不能凭空多摆芯片。
 * 这里用"裸片上的细线定位框 + 命中盒"表示区域,并明确它是**教学叠加层**:
 * 不是实物丝印,也不代表 die 内真实版图边界(见 docs/round3/pcb/GAPS.md)。
 */
LX.models.cpu.regionMarker = function (name, cx, cz, w, d, y) {
  const g = new THREE.Group();
  g.name = name;
  /* 区域标记必须是**贴在裸片表面的一圈细线**,不能抬起来:
   * 之前 0.55 不透明度 + 6mm 宽的亮蓝框浮在 die 上方,在主板视图里看着
   * 就像"CPU 上面又叠了一颗 GPU 芯片"(用户反馈)。改成 0.5mm 细线、30% 不透明度。 */
  const mat = new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.30, depthWrite: false });
  const t = 0.0022;
  const seg = [[w, t, 0, -d / 2], [w, t, 0, d / 2], [t, d, -w / 2, 0], [t, d, w / 2, 0]];
  for (const [sw, sd, ox, oz] of seg) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.0006, sd), mat);
    bar.position.set(cx + ox, y + 0.0005, cz + oz);
    bar.userData.noOutline = true;
    g.add(bar);
  }
  const hit = new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, d), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(cx, y, cz);
  hit.userData.isHitbox = true;
  g.add(hit);
  return g;
};

// 主板上的 CPU:同封装缩放到 35×24mm(1 单位 = 100mm)
LX.models.cpu.buildBGA = function () {
  const pkg = LX.models.cpu.package();
  const g = new THREE.Group();
  g.add(pkg);
  g.scale.setScalar(0.22);
  return g;
};

LX.models.cpu.build = function () {
  const pkg = LX.models.cpu.package();
  const g = new THREE.Group();
  g.add(pkg);
  return g;
};
