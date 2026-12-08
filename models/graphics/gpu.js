/* ============================================================
 * models/graphics/gpu.js — 集成显卡(Iris Xe 核显)区域放大视图
 * E06 修正:本机配置为 CPU 封装内集成显卡(共享 LPDDR5,无独立显存)。
 * 旧版"比 CPU 更大的裸片 + 环绕 GDDR6X 颗粒"是独显几何,与规格表矛盾;
 * 现为 CPU 封装内 GPU 裸片区域的放大示意:EU 阵列 + 共享内存 PHY 条带,
 * 无任何独立显存颗粒。板上组名 'gpu' = 子节点入口(下钻管线与显示面板)。
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.gpu = {};

// GPU 专用 die 纹理:EU 执行单元阵列(集成显卡规模,远小于独显 die)
let _gpuDie = null;
LX.models.gpu.dieTexture = function () {
  if (_gpuDie) return _gpuDie;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = LX.textures.random(21);
  g.fillStyle = '#0d1119';
  g.fillRect(0, 0, S, S);
  // EU 阵列:8 组 × 每组 10 个 EU 小块(共 80 EU,与规格表一致)
  for (let zx = 0; zx < 4; zx++)
    for (let zy = 0; zy < 2; zy++) {
      const x = 24 + zx * 122, y = 20 + zy * 118, w = 108, h = 100;
      g.fillStyle = zx % 2 === zy % 2 ? '#152338' : '#131f30';
      g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(150,200,255,0.28)';
      g.strokeRect(x, y, w, h);
      g.save();
      g.beginPath(); g.rect(x, y, w, h); g.clip();
      for (let i = x + 4; i < x + w; i += 5) {
        g.strokeStyle = 'rgba(120,190,255,0.22)';
        g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke();
      }
      for (let j = y + 4; j < y + h; j += 5) {
        g.strokeStyle = 'rgba(170,150,255,0.14)';
        g.beginPath(); g.moveTo(x, j); g.lineTo(x + w, j); g.stroke();
      }
      g.restore();
    }
  // 底部:媒体引擎 + 共享内存 PHY(集成显卡显存走封装内互连,不挂独立颗粒)
  g.fillStyle = '#1c2a1e';
  g.fillRect(24, 268, 460, 80);
  g.strokeStyle = 'rgba(200,220,255,0.3)';
  g.strokeRect(24, 268, 460, 80);
  g.font = '16px monospace';
  g.fillStyle = 'rgba(200,230,255,0.7)';
  g.fillText('Iris Xe · 80 EU · 共享 LPDDR5', 60, 312);
  _gpuDie = new THREE.CanvasTexture(c);
  _gpuDie.encoding = THREE.sRGBEncoding;
  return _gpuDie;
};

LX.models.gpu.build = function () {
  const M = LX.materials;
  const g = new THREE.Group();
  g.name = 'gpu'; // 主板上的子节点入口

  // CPU 封装基板局部(集成显卡与 CPU 同封装:深色封装基板,非 PCB 绿)
  const substrate = LX.geo.rbox(1.0, 0.018, 0.9, M.mat(0x24313f, { metalness: 0.2, roughness: 0.6 }), 0.008, 1);
  substrate.position.y = 0.009;
  g.add(substrate);

  // GPU 裸片区域(封装内,占用封装一角:EU 阵列纹理)
  const die = LX.geo.rbox(0.62, 0.026, 0.52,
    M.mat(0xffffff, {
      map: LX.models.gpu.dieTexture(), metalness: 0.35, roughness: 0.26,
      emissive: 0x0c1626, emissiveIntensity: 0.5,
    }), 0.005, 1);
  die.position.y = 0.031;
  die.name = 'raster'; // 裸片 = 光栅化管线子节点入口(板上复用时无副作用)
  g.add(die);

  // 共享内存 PHY 接口条带(显存数据经封装内互连通往 LPDDR5,不是独立颗粒)
  const phyMat = M.mat(0x171a20, { metalness: 0.25, roughness: 0.55, roughnessMap: LX.textures.grain() });
  [[-0.28, -0.36], [0.04, -0.36], [-0.28, 0.36], [0.04, 0.36]].forEach(([x, z]) => {
    const strip = LX.geo.rbox(0.26, 0.026, 0.12, phyMat, 0.004, 1);
    strip.position.set(x + 0.12, 0.032, z);
    g.add(strip);
  });

  // 供电小电感排(核显供电轨)
  for (let i = 0; i < 4; i++) {
    const ind = LX.geo.cyl(0.022, 0.03, M.mat(0x1b1d22, { metalness: 0.3, roughness: 0.7, roughnessMap: LX.textures.grain() }), 12);
    ind.position.set(-0.4 + i * 0.1, 0.05, -0.18);
    g.add(ind);
  }

  return g;
};

/* ---------- GPU 节点模型:封装 + 旁侧迷你显示面板('display' 入口) ---------- */
LX.models.gpu.buildNode = function () {
  const g = LX.models.gpu.build();
  const M = LX.materials;

  const panel = new THREE.Group();
  panel.name = 'display';
  const stand = LX.geo.cyl(0.03, 0.22, M.mat(0x2b2f36, { metalness: 0.5, roughness: 0.4 }), 12);
  stand.position.set(-0.95, 0.11, -0.72);
  const base = LX.geo.rbox(0.3, 0.02, 0.2, M.mat(0x2b2f36, { metalness: 0.5, roughness: 0.4 }), 0.008, 1);
  base.position.set(-0.95, 0.01, -0.72);
  const bezel = LX.geo.rbox(0.62, 0.4, 0.03, M.mat(0x1c2026, { metalness: 0.4, roughness: 0.5, roughnessMap: LX.textures.grain() }), 0.012, 2);
  bezel.position.set(-0.95, 0.42, -0.72);
  // 自发光画面(输出帧示意,Bloom 拾取)
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 96;
  const cg = cv.getContext('2d');
  cg.fillStyle = '#04101c'; cg.fillRect(0, 0, 128, 96);
  for (let i = 0; i < 5; i++) cg.fillRect(8 + i * 24, 60, 18, 28);
  cg.fillStyle = '#4cc2ff'; cg.fillRect(8, 12, 60, 8);
  cg.fillStyle = '#ffd75e'; cg.fillRect(8, 28, 40, 6);
  const tex = new THREE.CanvasTexture(cv);
  tex.encoding = THREE.sRGBEncoding;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.32),
    new THREE.MeshStandardMaterial({
      map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9,
      roughness: 0.2, metalness: 0,
    }));
  screen.position.set(-0.95, 0.42, -0.703);
  panel.add(base, stand, bezel, screen);
  g.add(panel);
  return g;
};
