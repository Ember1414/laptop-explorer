/* ============================================================
 * core/materials.js — PBR 材质预设库 + 程序化纹理
 * 统一标准参数(QUALITY_BASELINE 一):金属/塑料/玻璃/橡胶等,
 * 所有部件从这里取材质,禁止各文件自造参数。
 * ============================================================ */
window.LX = window.LX || {};
LX.materials = {};
LX.textures = {};

const _mat = (color, opts = {}) =>
  // F1 材质分类:默认按介质表面(塑料/涂层,metalness≈0)处理,
  // 金属必须显式声明 metalness(PHOTOREAL §7:非金属不得沿用金属响应)
  // Q4:介质默认 envMapIntensity 0.45 —— 摄影棚亮柔光箱下,未显式声明的
  // 塑料/涂层近景(键盘/单键)曾被默认 1.0 的环境反射冲成灰白;
  // 金属预设(alu/hinge/copper 等)显式给 1.0~1.2,不受此默认影响
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.45, ...opts });

/* ---------- 程序化微表面纹理(单例,多模型共享) ---------- */

// 方向性拉丝(金属): roughnessMap + bumpMap 用
// 关键:作为粗糙度乘子,它必须是“接近 1”的高键值(0.82~1.0)。
// 旧实现是 0.42~0.65 的中灰,会把 scalar roughness 砍半——
// 表面看着“不粗糙”,反射却支离破碎,结果就是塑料感。
// repeat 按部件尺寸取(~ 大件 7×3 / 小件 3×2),避免同一个
// 256² 贴图被拉成两种不同的拉丝密度。
let _brushedBase = null;
const _brushedCache = new Map();
LX.textures.brushed = function (repeatX = 7, repeatY = 3) {
  const key = repeatX + 'x' + repeatY;
  if (_brushedCache.has(key)) return _brushedCache.get(key);
  if (!_brushedBase) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    const rnd = mulberry32(5);
    g.fillStyle = '#e6e6e6';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      // 每行一条方向性拉丝,亮度随机抖动(极淡的粗糙度差)
      const v = 208 + rnd() * 40;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, y, 256, 1);
      if (rnd() < 0.22) { // 偶发的拉丝亮线(氧化纹)
        const x = rnd() * 256;
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.fillRect(x, y, 30 + rnd() * 90, 1);
      }
    }
    _brushedBase = c;
  }
  const tex = new THREE.CanvasTexture(_brushedBase);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.userData.shared = true;
  _brushedCache.set(key, tex);
  return tex;
};

// 磨砂颗粒(塑料/橡胶):roughnessMap 用
let _grain = null;
LX.textures.grain = function () {
  if (_grain) return _grain;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 190 + Math.random() * 50;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  _grain = new THREE.CanvasTexture(c);
  _grain.wrapS = _grain.wrapT = THREE.RepeatWrapping;
  _grain.userData.shared = true;
  return _grain;
};

// PCB 颜色贴图:多层色调的阻焊层 + 顶/内层铜走线 + 焊盘 + 丝印
// 密度要求(QUALITY_BASELINE 〇.5):近距离看不出"是贴图"
let _pcb = null;
LX.textures.pcbColor = function () {
  if (_pcb) return _pcb;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = mulberry32(3);

  // 分区阻焊层:不同区域深浅微差(模拟不同叠层/批次)
  g.fillStyle = '#1c4230';
  g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(28,74,50,0.75)';
  g.fillRect(0, 0, S * 0.62, S);
  g.fillStyle = 'rgba(24,64,44,0.8)';
  g.fillRect(S * 0.62, 0, S * 0.38, S * 0.4);
  g.fillStyle = 'rgba(34,86,58,0.55)';
  g.fillRect(S * 0.55, S * 0.5, S * 0.45, S * 0.5);

  // 内层铜走线(暗铜色,宽而淡,透过阻焊隐约可见)
  g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(146,100,52,${0.16 + rnd() * 0.14})`;
    g.lineWidth = 3 + rnd() * 5;
    let x = rnd() * S, y = rnd() * S;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 3; k++) {
      if (rnd() < 0.5) x += (rnd() - 0.5) * 300; else y += (rnd() - 0.5) * 300;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // 顶层铜走线(亮铜色,细密,主干+分支)
  for (let i = 0; i < 130; i++) {
    const bright = rnd() < 0.25;
    g.strokeStyle = bright ? `rgba(222,168,96,${0.75 + rnd() * 0.2})` : `rgba(184,132,68,${0.45 + rnd() * 0.25})`;
    g.lineWidth = bright ? 2.5 + rnd() * 2 : 1.2 + rnd() * 2;
    let x = rnd() * S, y = rnd() * S;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      if (rnd() < 0.5) x += (rnd() - 0.5) * 260; else y += (rnd() - 0.5) * 260;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // 地层敷铜网格(细十字网格,极淡)
  g.strokeStyle = 'rgba(120,150,120,0.10)';
  g.lineWidth = 1;
  for (let i = 0; i < S; i += 26) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke();
  }

  // 过孔(小圆点:暗环+亮心)
  for (let i = 0; i < 240; i++) {
    const x = rnd() * S, y = rnd() * S, r = 1.5 + rnd() * 2;
    g.fillStyle = 'rgba(90,90,96,0.9)';
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(210,160,90,0.9)';
    g.beginPath(); g.arc(x, y, r * 0.45, 0, 7); g.fill();
  }

  // 金手指焊盘(成排小金块,常见于芯片/连接器旁)
  for (let i = 0; i < 26; i++) {
    const x = rnd() * S, y = rnd() * S, n = 4 + Math.floor(rnd() * 8);
    const vert = rnd() < 0.5;
    g.fillStyle = 'rgba(222,180,96,0.9)';
    for (let k = 0; k < n; k++) {
      if (vert) g.fillRect(x + k * 7, y, 4.5, 9 + rnd() * 6);
      else g.fillRect(x, y + k * 7, 9 + rnd() * 6, 4.5);
    }
  }

  // 丝印:白色位号框线 + 文字
  g.fillStyle = 'rgba(232,238,244,0.85)';
  g.strokeStyle = 'rgba(232,238,244,0.7)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 34; i++) {
    const x = rnd() * S, y = rnd() * S;
    g.strokeRect(x, y, 16 + rnd() * 34, 8 + rnd() * 12);
  }
  g.font = '13px monospace';
  for (let i = 0; i < 40; i++) {
    g.fillText(['R', 'C', 'U', 'Q', 'L', 'D'][i % 6] + (1 + Math.floor(rnd() * 999)), rnd() * S * 0.96, rnd() * S * 0.97);
  }
  _pcb = new THREE.CanvasTexture(c);
  _pcb.encoding = THREE.sRGBEncoding;
  _pcb.userData.shared = true;
  return _pcb;
};

// PCB 法线贴图:从高度图(走线/焊盘凸起)实时计算,让走线有浮凸立体感
let _pcbN = null;
LX.textures.pcbNormal = function () {
  if (_pcbN) return _pcbN;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = mulberry32(77);
  // 高度图:底面中灰;走线/焊盘凸起;过孔凹点
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 110; i++) {
    g.strokeStyle = `rgba(200,200,200,${0.5 + rnd() * 0.4})`;
    g.lineWidth = 1.5 + rnd() * 2.5;
    let x = rnd() * S, y = rnd() * S;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      if (rnd() < 0.5) x += (rnd() - 0.5) * 260; else y += (rnd() - 0.5) * 260;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 130; i++) {
    g.fillStyle = `rgba(230,230,230,${0.6 + rnd() * 0.3})`;
    g.fillRect(rnd() * S, rnd() * S, 5 + rnd() * 8, 4 + rnd() * 4);
  }
  const img = g.getImageData(0, 0, S, S);
  const h = (x, y) => img.data[((y + S) % S * S + (x + S) % S) * 4] / 255;
  const out = g.createImageData(S, S);
  const strength = 2.2;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (h(x - 1, y) - h(x + 1, y)) * strength;
      const dy = (h(x, y - 1) - h(x, y + 1)) * strength;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * S + x) * 4;
      out.data[i] = 128 + (dx / len) * 127;
      out.data[i + 1] = 128 + (dy / len) * 127;
      out.data[i + 2] = 128 + (1 / len) * 127;
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  _pcbN = new THREE.CanvasTexture(c);
  _pcbN.userData.shared = true;
  return _pcbN;
};

// 屏幕桌面内容(自发光贴图,供 Bloom 拾取)
let _screen = null;
LX.textures.screen = function () {
  if (_screen) return _screen;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 320;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#0c2038');
  grad.addColorStop(0.55, '#123a5c');
  grad.addColorStop(1, '#0a1420');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 320);
  g.fillStyle = 'rgba(180,215,255,0.85)';
  g.fillRect(60, 50, 190, 120);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillRect(60, 50, 190, 22);
  g.fillStyle = 'rgba(150,190,235,0.8)';
  g.fillRect(280, 90, 170, 130);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(280, 90, 170, 20);
  g.fillStyle = 'rgba(10,20,30,0.85)';
  g.fillRect(0, 296, 512, 24);
  g.fillStyle = '#7fd4ff';
  for (let i = 0; i < 7; i++) g.fillRect(14 + i * 26, 302, 18, 12);
  _screen = new THREE.CanvasTexture(c);
  _screen.encoding = THREE.sRGBEncoding;
  _screen.userData.shared = true;
  return _screen;
};

// 屏幕防眩光(AG)涂层:高键值的极细亚光颗粒。
// 作为 roughnessMap 乘子 → 只在镜面反射上打散一点点,不改变底色。
// 关键:r147 每个材质只有一个 uvTransform,roughnessMap 会“抢”
// emissiveMap 的 UV —— 这张图必须与屏幕同尺寸且 repeat(1,1),
// 否则桌面贴图会被采样到 [0,1/9]×[0,1/6],整屏缩小到角落。
let _ag = null;
LX.textures.agGloss = function () {
  if (_ag) return _ag;
  const W = 1024, H = 640;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const rnd = mulberry32(23);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 224 + rnd() * 30; // 0.88~1.0
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  _ag = new THREE.CanvasTexture(c);
  _ag.wrapS = _ag.wrapT = THREE.RepeatWrapping;
  _ag.repeat.set(1, 1);
  _ag.userData.shared = true;
  return _ag;
};

// 触控板玻璃的指印/油污层:低键值贴图(基础 ≈0.08),
// 配合 scalar roughness=1 使用 —— 玻璃主体镜面,局部被手摸花。
let _smudge = null;
LX.textures.smudge = function () {
  if (_smudge) return _smudge;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = mulberry32(41);
  g.fillStyle = 'rgb(20,20,20)';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * S, y = rnd() * S, r = 18 + rnd() * 46;
    const v = 90 + rnd() * 50;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${v},${v},${v},0.5)`);
    grad.addColorStop(1, 'rgba(20,20,20,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  // 发丝划痕:玻璃只用“更亮一点”的细线,不画深色划痕
  g.strokeStyle = 'rgba(150,150,150,0.45)';
  for (let i = 0; i < 18; i++) {
    g.lineWidth = 0.6 + rnd() * 0.8;
    const x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * (20 + rnd() * 90), y + Math.sin(a) * (20 + rnd() * 90));
    g.stroke();
  }
  _smudge = new THREE.CanvasTexture(c);
  _smudge.wrapS = _smudge.wrapT = THREE.RepeatWrapping;
  _smudge.userData.shared = true;
  return _smudge;
};

// 接触阴影贴花:方向光阴影只能给出“投射方向”,贴地的一圈暗部
// 才能把机器“压”在地面上(否则再好的材质也像悬空模型)。
let _contact = null;
LX.textures.contactShadow = function () {
  if (_contact) return _contact;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  const grad = g.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.5);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  _contact = new THREE.CanvasTexture(c);
  _contact.userData.shared = true;
  return _contact;
};

/* ---------- 碳纤维斜纹(twill)织纹:顶盖外表面 ----------
 * 2×2 斜纹:每格由两组正交纤维束交替压叠,亮度差极淡。
 * 作为 roughnessMap + bumpMap 使用(键值 0.86~1.0,不改变底色),
 * 避免把织纹画成黑白棋盘格(那会读作"碳纤贴纸")。 */
let _weave = null;
LX.textures.weave = function (repeatX = 26, repeatY = 18) {
  const key = 'w' + repeatX + 'x' + repeatY;
  if (!_weave) _weave = new Map();
  if (_weave.has(key)) return _weave.get(key);
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const cell = 32;                        // 4 束一个斜纹周期
  g.fillStyle = '#ededed';
  g.fillRect(0, 0, S, S);
  for (let by = 0; by < S / cell; by++) {
    for (let bx = 0; bx < S / cell; bx++) {
      // 2×2 斜纹:当 (bx+by)%4 < 2 时该格为经向(纵向)束在上
      const warp = ((bx + by) % 4) < 2;
      for (let k = 0; k < cell; k += 2) {
        const on = (k % 8) < 4;
        g.fillStyle = warp
          ? (on ? 'rgba(252,252,252,0.55)' : 'rgba(214,214,214,0.35)')
          : (on ? 'rgba(228,228,228,0.45)' : 'rgba(242,242,242,0.30)');
        if (warp) g.fillRect(bx * cell, by * cell + k, cell, 2);
        else g.fillRect(bx * cell + k, by * cell, 2, cell);
      }
    }
  }
  // 极淡的整体噪点:避免织纹完全周期化
  const rnd = mulberry32(83);
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = `rgba(255,255,255,${rnd() * 0.06})`;
    g.fillRect(rnd() * S, rnd() * S, 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.userData.shared = true;
  _weave.set(key, tex);
  return tex;
};

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
LX.textures.random = mulberry32;

/* ---------- 材质预设 ----------
 * 阶段 C:所有金属都配了"有形状的环境反射"(core/lighting 的摄影棚)
 * 与合理的 envMapIntensity。没有反射源的金属 = 塑料,这是本项目
 * 之前最大的质感损失点(buildNode 曾把所有材质强制压到 0.35)。
 */
LX.materials = {
  mat: _mat,

  // 阳极氧化铝机身:metalness 0.9 / roughness 0.38 / 氧化膜清漆 0.22 / env 1.15
  // (旧值 0.85 / 0.85 → 漫反射占主导,拉丝图又把粗糙度砍半,读作哑光塑料)
  alu: () => new THREE.MeshPhysicalMaterial({
    color: 0xaab2bc,
    metalness: 0.9, roughness: 0.38,
    roughnessMap: LX.textures.brushed(7, 3),
    bumpMap: LX.textures.brushed(7, 3), bumpScale: 0.00035,
    clearcoat: 0.22, clearcoatRoughness: 0.32,
    envMapIntensity: 1.15,
  }),
  aluDark: () => new THREE.MeshPhysicalMaterial({
    color: 0x767e88,
    metalness: 0.88, roughness: 0.42,
    roughnessMap: LX.textures.brushed(7, 3),
    bumpMap: LX.textures.brushed(7, 3), bumpScale: 0.0003,
    clearcoat: 0.18, clearcoatRoughness: 0.38,
    envMapIntensity: 1.1,
  }),
  /* A 壳:碳纤维增强塑料(CFRP),哑光深黑 + 细斜纹织纹。
   * 介质(不是金属):metalness 0,靠 clearcoat 很低的涂层反射读作"碳纤涂层"。
   * 参数为照片判定的 C 级近似,见 docs/round3/reference/DEVICE_LOCK.md */
  carbonTop: () => new THREE.MeshPhysicalMaterial({
    color: 0x191b1e,
    metalness: 0.0, roughness: 0.54,
    roughnessMap: LX.textures.weave(26, 18),
    bumpMap: LX.textures.weave(26, 18), bumpScale: 0.00038, // 织纹更"吃光"(斜看才有颗粒)
    clearcoat: 0.14, clearcoatRoughness: 0.46,
    // 软触涂层的高光"绒感":只抬边缘,不整体提亮
    sheen: 0.22, sheenRoughness: 0.85, sheenColor: new THREE.Color(0x33383f),
    envMapIntensity: 0.80,
  }),
  /* C 壳 / D 壳:镁合金 + 哑光黑涂层(涂层为介质,金属只从磨损边缘透出) */
  /* 镁合金黑色涂层:哑光,不带 roughnessMap —— 颗粒图数值偏低,会乘出
   * 局部高光(近景掌托曾渲染成"银色喷砂铝")。要颗粒感用 bump 而非 roughness。 */
  magPaint: () => new THREE.MeshPhysicalMaterial({
    color: 0x1f2124,
    metalness: 0.02, roughness: 0.88,   // 哑光涂层:高光必须压到几乎看不见
    clearcoat: 0.0,
    envMapIntensity: 0.10,
  }),
  // 键帽:ABS/PBT 哑光,字符不透光(非背光键)/背光另有导光层
  // 键帽:PBT 哑光黑。不带 roughnessMap(颗粒图会乘出局部镜面斑点 → 像湿塑料)
  keycap: () => _mat(0x1a1d22, { metalness: 0.02, roughness: 0.74, envMapIntensity: 0.3 }),
  // TrackPoint 帽:红色橡胶,表面细颗粒 + 轻微半透
  trackpoint: () => _mat(0xb3151b, { metalness: 0.0, roughness: 0.72, roughnessMap: LX.textures.grain(), envMapIntensity: 0.55 }),
  // 屏幕边框:黑色 PC/ABS 哑光(不是金属)
  bezel: () => _mat(0x121417, { metalness: 0.05, roughness: 0.68, roughnessMap: LX.textures.grain(), envMapIntensity: 0.45 }),
  // 金属转轴:机械加工面,比阳极氧化面更光,带方向性反射
  hinge: () => _mat(0x9aa2ad, { metalness: 0.95, roughness: 0.28, envMapIntensity: 1.2 }),
  // 接口屏蔽壳:金属但被深色喷涂覆盖,只留边缘反射
  port: () => _mat(0x14181f, { metalness: 0.7, roughness: 0.42, envMapIntensity: 1.0 }),
  // PCB(颜色贴图:多层铜/阻焊;法线贴图:走线浮凸)
  pcb: () => _mat(0xffffff, {
    map: LX.textures.pcbColor(), normalMap: LX.textures.pcbNormal(),
    normalScale: new THREE.Vector2(0.55, 0.55),
    metalness: 0.2, roughness: 0.6, envMapIntensity: 0.7,
  }),
  // 芯片封装:环氧塑封料,不是金属(旧值 metalness 0.5 会反出一层假高光)
  chip: () => _mat(0x14171c, { metalness: 0.1, roughness: 0.52, envMapIntensity: 0.6 }),
  // 铜(热管/鳍片/引脚)
  copper: () => _mat(0xc9863a, { metalness: 0.95, roughness: 0.3, envMapIntensity: 1.0 }),
  // 电池软包铝塑膜:外层是深灰绝缘膜(不是亮银铝壳),
  // 只有封边处能隐约看到铝层反光
  pouch: () => _mat(0x2b2e33, { metalness: 0.12, roughness: 0.72, roughnessMap: LX.textures.grain(), envMapIntensity: 0.35 }),
  // 橡胶(脚垫/减震垫):高 roughness 无光泽
  rubber: () => _mat(0x141414, { metalness: 0, roughness: 1, roughnessMap: LX.textures.grain(), envMapIntensity: 0.5 }),
  // 深色塑料(键盘托盘/扬声器等):磨砂颗粒
  plasticDark: () => _mat(0x262b33, { metalness: 0.05, roughness: 0.75, roughnessMap: LX.textures.grain(), envMapIntensity: 0.9 }),
  // 机身内衬(吸光)
  dark: () => _mat(0x0a0c10, { metalness: 0, roughness: 1, envMapIntensity: 0.25 }),

  // 屏幕盖玻璃:关屏时的深灰镜面(4% 菲涅耳反射靠 clearcoat 拿,
  // 不是靠 metalness —— 玻璃是介质,不是金属)
  screenGlass: () => new THREE.MeshPhysicalMaterial({
    color: 0x05070a, metalness: 0.0, roughness: 0.06,
    clearcoat: 1, clearcoatRoughness: 0.03,
    envMapIntensity: 1.6,
  }),
  // 屏幕面板:底色黑 + 防眩光颗粒 + 自发光桌面内容(Bloom 拾取)
  screenPanel: (emissiveMap) => new THREE.MeshPhysicalMaterial({
    color: 0x090d12, metalness: 0.0, roughness: 0.12,
    roughnessMap: LX.textures.agGloss(),
    clearcoat: 1, clearcoatRoughness: 0.05,
    emissive: 0xffffff, emissiveMap, emissiveIntensity: 0.05,
    envMapIntensity: 1.5,
  }),
  /* 触控板:Mylar 面贴玻璃(黑),不是银色金属板。
   * ThinkPad 触控板表面为深黑微纹理玻璃,四周与 C 壳留缝。
   * 旧值 0x9aa4ae(为在旧银色机身上"接近周围铝面")在本轮作废。 */
  touchGlass: () => new THREE.MeshPhysicalMaterial({
    color: 0x101317, metalness: 0.02, roughness: 0.46,
    clearcoat: 0.22, clearcoatRoughness: 0.34,
    envMapIntensity: 0.32,
  }),
  // 自发光 LED/指示灯
  led: (color = 0x33ff88, intensity = 2.6) => new THREE.MeshStandardMaterial({
    color: 0x0a2015, emissive: color, emissiveIntensity: intensity,
  }),
};
