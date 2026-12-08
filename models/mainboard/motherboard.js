/* ============================================================
 * models/mainboard/motherboard.js — 主板 v2(全宽板,对标真机拆解)
 * 板身 29.8 × 10.2 cm,横贯机身后部;板边缘自带 I/O 座,
 * 与两侧墙板开孔逐一对齐(HDMI/USB-A 左缘,USB-C×2/3.5mm 右缘)。
 * 布线真实特征:CPU BGA 扇出、内存蛇形等长总线、差分对、
 * 粗电源路径、边缘过孔缝合、丝印位号。
 * 后中缺口容纳离心风扇(风口对齐后墙散热槽)。
 * 命名组(子节点入口):cpu / gpu / chipset / wifi / codec / rom / vrm /
 * memory(板上 LPDDR)/ m2(板上 M.2 总成)。
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.motherboard = {};

const M = LX.materials;

// E08:板宽/深唯一来源 = LX.profile.interior.board(298×106mm,1 局部单位 = 10cm);
// 旧版本地常量与配置表各写一份,曾出现 112/106 两个深度互相矛盾
const BW = (window.LX && LX.profile && LX.profile.interior && LX.profile.interior.board) ? LX.profile.interior.board.W : 2.98;
const BD = (window.LX && LX.profile && LX.profile.interior && LX.profile.interior.board) ? LX.profile.interior.board.D : 1.06; // 板深与后墙内面平齐

function mkMats() {
  return {
    cap: M.mat(0x2b2f36, { metalness: 0.55, roughness: 0.4, roughnessMap: LX.textures.grain() }),
    capTop: M.mat(0x33383f, { metalness: 0.5, roughness: 0.45 }),
    groove: M.mat(0x101318, { metalness: 0.4, roughness: 0.6 }),
    inductor: M.mat(0x1b1d22, { metalness: 0.3, roughness: 0.75, roughnessMap: LX.textures.grain() }),
    mosfet: M.mat(0x1f2329, { metalness: 0.45, roughness: 0.4 }),
    substrate: M.mat(0x35604a, { metalness: 0.2, roughness: 0.6 }),
    gold: M.mat(0xc9a227, { metalness: 0.9, roughness: 0.3 }),
    passiveSilver: M.mat(0xb0b4ba, { metalness: 0.8, roughness: 0.35 }),
    passiveDark: M.mat(0x2a2e35, { metalness: 0.4, roughness: 0.5 }),
    // 连接器壳体:真机是深灰/黑色 LCP,不是奶白(旧值 0xe8e2d4 让 M.2/电池座像白纸板)
    socket: M.mat(0x24282e, { metalness: 0.2, roughness: 0.55 }),
    socketCream: M.mat(0xd9d2c2, { metalness: 0.1, roughness: 0.6 }), // 少数白色座(保留备用)
    dram: M.mat(0x171a20, { metalness: 0.25, roughness: 0.55, roughnessMap: LX.textures.grain() }),
    shell: M.mat(0x3a4048, { metalness: 0.75, roughness: 0.35 }),
    tongue: M.mat(0x14171c, { metalness: 0.3, roughness: 0.5 }),
    /* ----- boardDetail / boardDetail2 细节层引用的字段 -----
     * 缺失时 THREE.Mesh(geo, undefined) 会落到默认白色材质 ——
     * 这就是此前屏蔽罩/排线座/过孔整片发白的原因(F2 修复) */
    shieldDark: M.mat(0x33383f, { metalness: 0.7, roughness: 0.5, roughnessMap: LX.textures.grain() }),
    via: M.mat(0x9a7630, { metalness: 0.9, roughness: 0.35 }),
    trace: M.mat(0xb8893c, { metalness: 0.85, roughness: 0.4 }),
    coinCell: M.mat(0xc9ccd2, { metalness: 0.9, roughness: 0.25 }),
    esd: M.mat(0x1f2329, { metalness: 0.45, roughness: 0.4 }),
    fuseCap: M.mat(0x8a8f98, { metalness: 0.85, roughness: 0.3 }),
    fuseGlass: new THREE.MeshPhysicalMaterial({ color: 0xc8d4da, metalness: 0, roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 0.8 }),
    holder: M.mat(0x565d68, { metalness: 0.7, roughness: 0.35 }),
    latch: M.mat(0x8a6a3a, { metalness: 0.2, roughness: 0.75 }),
    ledPower: new THREE.MeshStandardMaterial({ color: 0x0a2015, emissive: 0x33ff88, emissiveIntensity: 1.4, roughness: 0.3 }),
    ledCharge: new THREE.MeshStandardMaterial({ color: 0x201405, emissive: 0xffa940, emissiveIntensity: 0.8, roughness: 0.3 }),
    ledCaps: new THREE.MeshStandardMaterial({ color: 0x0a2015, emissive: 0x51e88c, emissiveIntensity: 1.0, roughness: 0.3 }),
    liner: M.mat(0x11161d, { roughness: 0.8 }),
    padGray: M.mat(0x5a6b7a, { roughness: 0.85, metalness: 0.05 }),
    qfn: M.chip(),
    ribbon: M.mat(0xc9a86a, { roughness: 0.5, metalness: 0.3 }),
    screw: M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 }),
    silk: M.mat(0xe8e2d4, { roughness: 0.6, metalness: 0.05 }),
    standoff: M.mat(0xb9975a, { metalness: 0.9, roughness: 0.35 }),
    whiteConn: M.mat(0xd8d2c4, { roughness: 0.65, metalness: 0.05 }),
    blackConn: M.mat(0x1a1e26, { roughness: 0.7, metalness: 0.1 }),
    xtal: M.mat(0xc9ccd2, { metalness: 0.9, roughness: 0.25 }),
  };
}

/* ---------- 元件工厂 ---------- */
LX.models.motherboard.capacitor = function (mats, r = 0.02, h = 0.05) {
  const g = new THREE.Group();
  const body = LX.geo.cyl(r, h, mats.cap, 14);
  body.position.y = h / 2;
  const rim = LX.geo.cyl(r * 0.78, 0.002, mats.capTop, 14);
  rim.position.y = h - 0.0005;
  const slotL = LX.geo.rbox(r * 1.3, 0.003, r * 0.22, mats.groove, 0, 1);
  slotL.position.y = h + 0.0002;
  const slotS = LX.geo.rbox(r * 0.22, 0.003, r * 1.3, mats.groove, 0, 1);
  slotS.position.y = h + 0.0002;
  g.add(body, rim, slotL, slotS);
  return g;
};

LX.models.motherboard.inductor = function (mats, r = 0.045, h = 0.05) {
  const g = new THREE.Group();
  const body = LX.geo.rbox(r * 2, h, r * 1.6, mats.inductor, 0.008, 1);
  body.position.y = h / 2;
  const winding = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.007, 8, 20), M.copper());
  winding.rotation.x = Math.PI / 2;
  winding.position.y = h + 0.002;
  g.add(body, winding);
  return g;
};

LX.models.motherboard.mosfet = function (mats, w = 0.08, h = 0.02, d = 0.05) {
  const g = new THREE.Group();
  const body = LX.geo.rbox(w, h, d, mats.mosfet, 0.004, 1);
  body.position.y = h / 2;
  const pin = LX.geo.rbox(w * 0.9, 0.004, d * 0.35, M.copper(), 0, 1);
  pin.position.set(0, h + 0.001, -d * 0.2);
  g.add(body, pin);
  return g;
};

LX.models.motherboard.chipPackage = function (mats, size, dieRatio = 0.62) {
  const g = new THREE.Group();
  const substrate = LX.geo.rbox(size, 0.018, size, mats.substrate, 0.004, 1);
  substrate.position.y = 0.009;
  const die = LX.geo.rbox(size * dieRatio, 0.026, size * dieRatio, M.chip(), 0.003, 1);
  die.position.y = 0.031;
  const mkPads = (z, seed) => LX.instanced.build(
    new THREE.SphereGeometry(0.004, 6, 6), mats.gold,
    LX.instanced.jitterGrid({
      from: [-size / 2 + 0.015, 0.002, z],
      step: [size / 9, 0, 0], cols: 10, rows: 1,
      jitterP: 0.002, jitterR: 0, scaleRange: [0.9, 1.1], seed,
    }));
  g.add(substrate, die, mkPads(-size / 2 + 0.015, 5), mkPads(size / 2 - 0.015, 6));
  return g;
};

/* ---------- PCB 贴图:由 data/pcbLayout.js 的分区/线束数据生成 ----------
 * 工艺约定(ROUND3_PCB_REPLICATION_SPEC §11):
 *  - 阻焊覆盖下的铜:表现为比阻焊略亮的绿,不是裸露亮金;只有焊盘/过孔金面。
 *  - 线宽按 mm 换算(0.09–1.4mm),不做 1.4mm 的"铜管"。
 *  - 过孔只出现在登记的孔组里,不做全板随机撒点。
 *  - 丝印只画器件轮廓/极性点/区域码(区域码是本站内部编号,不是实物丝印)。
 * 所有几何都来自 LX.pcbLayout,便于按同板照片逐项替换。 */
function pcbTexture() {
  const L = window.LX.pcbLayout;
  const W = 3000, H = Math.round(3000 * BD / BW);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const PX = W / (BW * 100);          // px / mm
  const X = (mm) => (mm / 100 + BW / 2) / BW * W;
  const Y = (mm) => (BD / 2 - mm / 100) / BD * H; // flipY:画布顶部 = +z 前缘
  const rnd = LX.textures.random(7);

  // 阻焊层
  g.fillStyle = L.solderMask;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 7000; i++) {
    g.fillStyle = `rgba(${12 + rnd() * 14 | 0},${52 + rnd() * 22 | 0},${30 + rnd() * 16 | 0},0.10)`;
    g.fillRect(rnd() * W, rnd() * H, 3, 3);
  }
  // 大面积敷铜(地):比阻焊略亮的绿,低对比
  const pours = [[-20, 6, 210, 62], [100, 18, 80, 70], [-120, 40, 70, 30], [30, -30, 60, 24]];
  for (const [cx, cz, w, d] of pours) {
    g.fillStyle = 'rgba(46,104,64,0.30)';
    g.fillRect(X(cx - w / 2), Y(cz + d / 2), w * PX, d * PX);
  }

  // 阻焊下铜线:两种色阶模拟不同层(表层更亮,内层更暗)
  const TOP = (a) => `rgba(74,140,92,${a})`;
  const INNER = (a) => `rgba(56,110,74,${a})`;
  const trace = (pts, wmm, col) => {
    g.strokeStyle = col;
    g.lineWidth = Math.max(wmm * PX, 0.8);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
    g.stroke();
  };
  const elbow = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0;
    const s = Math.min(Math.abs(dx), Math.abs(dz));
    const mx = x0 + Math.sign(dx) * s, mz = z0 + Math.sign(dz) * s;
    return Math.abs(dx) > Math.abs(dz) ? [[x0, z0], [mx, z0], [x1, z1]] : [[x0, z0], [x0, mz], [x1, z1]];
  };

  /* R4:板面走线场 —— 成组平行细线在中段做 45° 折弯,填掉大片"空绿"。
   * 这是一块 8 层板最直观的视觉特征:不是几条示意的线,而是成片的平行束。 */
  for (const f of (L.fields || [])) {
    const n = f.n;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * (f.pitch || 0.9);
      const x0 = f.x0, z0 = f.z0 + off, x1 = f.x1, z1 = f.z1 + off;
      const jog = (f.jog || 9) * (i % 2 ? 1 : -1);
      const mx = x0 + (x1 - x0) * 0.45, mz = z0 + (z1 - z0) * 0.45;
      trace([[x0, z0], [mx, z0 + jog], [x1, z1]], f.w || 0.09, i % 3 ? INNER(0.42) : TOP(0.46));
    }
  }

  for (const b of L.bundles) {
    const n = b.n;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * (b.gap || 0.4);
      const col = (i % 2 ? TOP(0.55) : INNER(0.50));
      if (b.kind === 'elbow') {
        // 起点沿 z 偏移,末端沿 x 偏移:形成真实扇出斜边
        trace(elbow(b.x0, b.z0 + off, b.x1 + off * 0.6, b.z1), b.w, col);
      } else if (b.kind === 'straight') {
        trace([[b.x0 + off, b.z0], [b.x1 + off, b.z1]], b.w, col);
      } else if (b.kind === 'pair') {
        trace(elbow(b.x0, b.z0 + off, b.x1, b.z1 + off), b.w, col);
      } else if (b.kind === 'serp') {
        const pts = [[b.x0 + off, b.z0]];
        const seg = (b.z1 - b.z0) / 9;
        for (let s = 0; s < 9; s++) {
          const zz = b.z0 + seg * (s + 0.5);
          pts.push([b.x0 + off + (s % 2 ? b.amp : -b.amp), zz]);
        }
        pts.push([b.x1 + off, b.z1]);
        trace(pts, b.w, col);
      } else if (b.kind === 'fanout') {
        const t = n === 1 ? 0.5 : i / (n - 1);
        const x = b.cx - b.span / 2 + t * b.span;
        const dir = i < n / 2 ? -1 : 1;
        trace([[x, b.cz], [x + dir * b.len * 0.45, b.cz + b.len * 0.55], [x + dir * b.len, b.cz + b.len]], b.w, col);
        g.fillStyle = 'rgba(196,166,88,0.85)';   // 焊盘:金面
        g.beginPath(); g.arc(X(x), Y(b.cz), Math.max(b.w * PX * 1.4, 1.6), 0, 7); g.fill();
      }
    }
  }

  // 过孔组:环 + 孔(不做随机撒点)
  for (const v of L.viaGroups) {
    for (let c = 0; c < v.cols; c++) {
      for (let r = 0; r < v.rows; r++) {
        const x = v.x + (c - (v.cols - 1) / 2) * v.pitch;
        const z = v.z + (r - (v.rows - 1) / 2) * v.pitch;
        g.fillStyle = 'rgba(150,120,52,0.95)';
        g.beginPath(); g.arc(X(x), Y(z), Math.max(v.r * PX, 1.2), 0, 7); g.fill();
        g.fillStyle = 'rgba(14,26,18,0.95)';
        g.beginPath(); g.arc(X(x), Y(z), Math.max(v.r * PX * 0.45, 0.5), 0, 7); g.fill();
      }
    }
  }

  /* ----- 丝印层(R4 重写) -----
   * 白丝印是"可读性"的关键:每颗器件有轮廓 + 1 脚点 + 位号(U1/J2/C37…),
   * 空焊位留框 + 金焊盘,角上 3 个光学定位点(fiducial)。
   * 位号是本站编号,不代表实物型号(见 GAPS)。 */
  g.lineWidth = 1.3;
  g.strokeStyle = 'rgba(228,234,228,0.52)';
  g.fillStyle = 'rgba(228,234,228,0.62)';
  const desigFont = `600 ${Math.round(1.55 * PX)}px monospace`;
  g.font = desigFont;
  const counters = {};
  const desig = (p) => {
    const pre = String(p.id).split('-')[0] || 'U';
    counters[pre] = (counters[pre] || 0) + 1;
    return pre + counters[pre];
  };
  for (const p of L.parts) {
    const x0 = X(p.x - p.w / 2), y0 = Y(p.z + p.d / 2), w = p.w * PX, h = p.d * PX;
    g.strokeRect(x0, y0, w, h);
    // 1 脚标记(左上一小段加粗线,真机丝印惯例)
    g.save();
    g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(x0 + 2, y0 + h * 0.18); g.lineTo(x0 + 2, y0 + 2); g.lineTo(x0 + w * 0.2, y0 + 2); g.stroke();
    g.restore();
    g.fillStyle = 'rgba(228,234,228,0.62)';
    g.fillText(desig(p), x0 + 3, y0 - Math.round(0.9 * PX));
  }
  // 空焊位:金焊盘两片 + 丝印框(不装件也要有位置)
  for (const pg of (L.padGroups || [])) {
    for (let c = 0; c < pg.cols; c++) {
      for (let r = 0; r < pg.rows; r++) {
        const px = pg.x + (c - (pg.cols - 1) / 2) * pg.pitch;
        const pz = pg.z + (r - (pg.rows - 1) / 2) * pg.pitch;
        g.fillStyle = 'rgba(198,168,92,0.9)';
        g.fillRect(X(px - pg.w / 2), Y(pz + pg.d / 2), pg.w * PX * 0.42, pg.d * PX);
        g.fillRect(X(px + pg.w / 2) - pg.w * PX * 0.42, Y(pz + pg.d / 2), pg.w * PX * 0.42, pg.d * PX);
        g.strokeStyle = 'rgba(228,234,228,0.34)';
        g.lineWidth = 1;
        g.strokeRect(X(px - pg.w / 2) - 4, Y(pz + pg.d / 2) - 4, pg.w * PX + 8, pg.d * PX + 8);
      }
    }
  }
  // 贴片簇的位号(每簇按确定性随机撒 10 个 R/C,数量固定)
  g.font = `600 ${Math.round(1.15 * PX)}px monospace`;
  g.fillStyle = 'rgba(228,234,228,0.5)';
  for (const cl of (L.passiveClusters || [])) {
    const r2 = LX.textures.random(cl.seed || 3);
    for (let i = 0; i < 10; i++) {
      const px = cl.x + (r2() - 0.5) * cl.w, pz = cl.z + (r2() - 0.5) * cl.d;
      g.fillText((r2() < 0.5 ? 'C' : 'R') + (10 + Math.floor(r2() * 89)), X(px), Y(pz));
    }
  }
  // 敷铜网格(hatch):真实板上的大面积地铜常用网格,远看是细密的斜纹
  for (const [cx, cz, w, d] of pours) {
    g.save();
    g.beginPath(); g.rect(X(cx - w / 2), Y(cz + d / 2), w * PX, d * PX); g.clip();
    g.strokeStyle = 'rgba(58,120,76,0.34)';
    g.lineWidth = 1;
    for (let i = -d; i < w; i += 3) {
      g.beginPath();
      g.moveTo(X(cx - w / 2 + i), Y(cz + d / 2));
      g.lineTo(X(cx - w / 2 + i + d), Y(cz - d / 2));
      g.stroke();
    }
    g.restore();
  }
  // 光学定位点(fiducial)×3:裸铜圈 + 中心点
  for (const [fx, fz] of [[-142, -46], [142, -46], [-142, 46]]) {
    g.fillStyle = 'rgba(200,168,88,0.95)';
    g.beginPath(); g.arc(X(fx), Y(fz), 1.6 * PX * 0.5, 0, 7); g.fill();
    g.strokeStyle = 'rgba(228,234,228,0.5)';
    g.lineWidth = 1.2;
    g.beginPath(); g.arc(X(fx), Y(fz), 1.6 * PX * 0.9, 0, 7); g.stroke();
  }
  // 区域码(内部编号;界面标注"非实物丝印")
  g.fillStyle = 'rgba(214,222,206,0.40)';
  g.font = `600 ${Math.round(1.2 * PX)}px monospace`;
  for (const r of L.regions) g.fillText(r.id, X(r.x[0]), Y(r.z[1]) + 1.6 * PX);
  // 板边:模型标识(不印虚构板号/认证)
  g.fillStyle = 'rgba(200,208,196,0.5)';
  g.font = `600 ${Math.round(1.6 * PX)}px monospace`;
  g.fillText('MODEL REF · NOT A VERIFIED PCB LAYOUT', X(-140), Y(-48));

  const tex = new THREE.CanvasTexture(cv);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 8;
  tex.repeat.set(1 / BW, 1 / BD);
  tex.offset.set(0.5, 0.5);
  return tex;
}

/* ---------- 板轮廓:全宽圆角矩形,后缘两角留双风扇缺口(参考 X1C G11) ---------- */
function boardOutline() {
  const s = new THREE.Shape();
  const w = 1.49, d = 0.53, r = 0.06;
  s.moveTo(-w + r, -d);
  s.lineTo(-1.30, -d);               // 左风扇缺口外缘
  s.lineTo(-1.30, -0.02);
  s.lineTo(-0.66, -0.02);
  s.lineTo(-0.66, -d);
  s.lineTo(0.66, -d);                // 中央桥(CPU 区)
  s.lineTo(0.66, -0.02);
  s.lineTo(1.30, -0.02);
  s.lineTo(1.30, -d);
  s.lineTo(w - r, -d);               // 右缺口外缘
  s.quadraticCurveTo(w, -d, w, -d + r);
  s.lineTo(w, d - r);
  s.quadraticCurveTo(w, d, w - r, d);
  s.lineTo(-w + r, d);
  s.quadraticCurveTo(-w, d, -w, d - r);
  s.lineTo(-w, -d + r);
  s.quadraticCurveTo(-w, -d, -w + r, -d);
  s.closePath();
  return s;
}

/* ---------- 主板模型 ---------- */
LX.models.motherboard.build = function () {
  const mats = mkMats();
  const g = new THREE.Group();

  // 裸板厚度 1.0mm(独立于器件高度;旧值 5mm 是"视觉基座",已废弃)
  const geo = new THREE.ExtrudeGeometry(boardOutline(), {
    depth: 0.010, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1,
    curveSegments: 8,
  });
  geo.rotateX(Math.PI / 2);
  const board = new THREE.Mesh(geo, M.mat(0xffffff, { map: pcbTexture(), metalness: 0.18, roughness: 0.62 }));
  board.position.y = 0.055; // 板顶面 0.055,底面 0.045
  g.add(board);

  // PCB 边缘分层(真机压合截面:铜层条纹沿四边可见)
  const edgeCv = document.createElement('canvas');
  edgeCv.width = 256; edgeCv.height = 32;
  const eg = edgeCv.getContext('2d');
  eg.fillStyle = '#0e3a20'; eg.fillRect(0, 0, 256, 32);
  [6, 13, 20, 26].forEach((y, i) => {
    eg.fillStyle = i % 2 ? 'rgba(201,162,39,0.85)' : 'rgba(10,30,18,0.9)';
    eg.fillRect(0, y, 256, 2.5);
  });
  const edgeTex = new THREE.CanvasTexture(edgeCv);
  edgeTex.encoding = THREE.sRGBEncoding;
  edgeTex.wrapS = THREE.RepeatWrapping;
  edgeTex.repeat.set(10, 1);
  const edgeMat = new THREE.MeshStandardMaterial({ map: edgeTex, metalness: 0.4, roughness: 0.5 });
  const edgeNS = LX.geo.rbox(BW, 0.010, 0.004, edgeMat, 0, 1);
  edgeNS.position.set(0, 0.050, -BD / 2 - 0.001);
  const edgeNS2 = LX.geo.rbox(BW, 0.010, 0.004, edgeMat, 0, 1);
  edgeNS2.position.set(0, 0.050, BD / 2 + 0.001);
  const edgeEW = LX.geo.rbox(0.004, 0.010, BD, edgeMat, 0, 1);
  edgeEW.position.set(-BW / 2 - 0.001, 0.050, 0);
  const edgeEW2 = LX.geo.rbox(0.004, 0.010, BD, edgeMat, 0, 1);
  edgeEW2.position.set(BW / 2 + 0.001, 0.050, 0);
  g.add(edgeNS, edgeNS2, edgeEW, edgeEW2);

  // 安装孔 ×6(避开风扇缺口区)
  for (const [hx, hz] of [[-1.4, -0.43], [1.4, -0.43], [-1.4, 0.43], [1.4, 0.43], [-0.45, -0.55], [0.95, 0.58]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 20), mats.gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(hx, 0.052, hz);
    /* 安装孔只是"穿过板的孔",不是 5.2mm 高的柱子。
     * 旧值 cyl(0.02, 0.052) 放在 y=0.028 → 实体从 0.002 一直到 0.054,
     * 既穿过底盖(0.011)又插进 PCB;主板组沿 y 的跨度因此虚增 5mm,
     * 也是"翻不过来"的原因之一。 */
    const hole = LX.geo.cyl(0.02, 0.014, M.dark(), 12);
    hole.position.set(hx, 0.050, hz);
    g.add(ring, hole);
  }

  /* ----- 后排:CPU(中央桥区,FCBGA 焊接) | VRM(右侧前段) -----
   * 该机没有独立 GPU/PCH:核显与 PCH 都在 CPU 封装内。
   * 原来的 gpuGrp(独立显卡)与 PCH 芯片 + 屏蔽罩已删除;
   * 'gpu' / 'chipset' 两个知识节点改为 CPU 封装内的区域标记(见 cpuPackage),
   * 不再凭空多出器件 —— ROUND3_PCB_REPLICATION_SPEC §13 / W13 / W17。 */
  const cpu = LX.models.cpu.buildBGA(); // 已缩放到 35×24mm
  cpu.name = 'cpu';
  cpu.position.set(0, 0.055, -0.08); // 板面 0.055,冷头正上方压住
  // gpu / chipset 的入口标记落在 CPU 裸片上(区域定位框,不是第二个芯片)
  cpu.children[0].add(
    LX.models.cpu.regionMarker('gpu', -0.15, 0, 0.28, 0.40, 0.0735),
    LX.models.cpu.regionMarker('chipset', 0.19, 0, 0.18, 0.40, 0.0735));

  // CPU VRM(板右段,避开风扇缺口):3 电感 + 6 MOSFET + 5 电容 + 控制 IC
  const vrm = new THREE.Group();
  vrm.name = 'vrm';
  const rnd = LX.textures.random(31);
  for (let i = 0; i < 3; i++) {
    /* 高度 5mm → 3.2mm:原值让电感顶到 C 壳内面 0.104(实测 0.109,静默穿插 5mm)。
     * 真机 U 系列板上的功率电感就是 3mm 级。 */
    const ind = LX.models.motherboard.inductor(mats, 0.045, 0.032);
    ind.position.set(0.95 + i * 0.1 + (rnd() - 0.5) * 0.008, 0.05, 0.05);
    vrm.add(ind);
  }
  for (let i = 0; i < 6; i++) {
    const mf = LX.models.motherboard.mosfet(mats);
    mf.position.set(0.92 + (i % 3) * 0.12 + (rnd() - 0.5) * 0.008, 0.05, i < 3 ? 0.17 : 0.27);
    mf.rotation.y = (rnd() - 0.5) * 0.05;
    vrm.add(mf);
  }
  for (let i = 0; i < 5; i++) {
    // 铝聚合物电容 4.5mm → 3.0mm(同因:顶部 0.104 是 C 壳内面)
    const cap = LX.models.motherboard.capacitor(mats, 0.02, 0.030);
    cap.position.set(0.92 + i * 0.08, 0.05, 0.4);
    vrm.add(cap);
  }
  const vrmCtrl = LX.geo.rbox(0.12, 0.02, 0.1, M.chip(), 0.003, 1);
  vrmCtrl.position.set(1.08, 0.06, 0.16);
  vrm.add(vrmCtrl);
  g.add(cpu, vrm);

  /* ----- 前排:LPDDR | M.2 | BIOS | WiFi | Codec -----
   * 内存:4 颗 LPDDR5 焊在 CPU 左侧(位置为 C 级推算;封装 13×10mm)。
   * 顶面只做激光蚀刻的方向点/批号样式,不印虚构容量与型号。 */
  const mem = new THREE.Group();
  mem.name = 'memory';
  const memFace = (() => {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 96;
    const sg = cv.getContext('2d');
    sg.fillStyle = '#14171c'; sg.fillRect(0, 0, 128, 96);
    // 激光蚀刻的浅灰字迹(型号未确认 → 只画无意义批号样式与方向点)
    sg.fillStyle = 'rgba(150,158,168,0.55)';
    sg.font = 'bold 13px monospace'; sg.textAlign = 'left';
    sg.fillText('•••••  ••', 10, 30);
    sg.fillStyle = 'rgba(150,158,168,0.35)';
    sg.fillRect(10, 44, 62, 3);
    sg.fillRect(10, 54, 44, 3);
    // 1 脚方向点
    sg.fillStyle = 'rgba(210,218,226,0.8)';
    sg.beginPath(); sg.arc(14, 78, 4, 0, 7); sg.fill();
    const t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    return t;
  })();
  for (let i = 0; i < 4; i++) {
    const px = -0.46, pz = -0.26 + i * 0.14;
    const pkg = LX.geo.rbox(0.13, 0.012, 0.10, mats.dram, 0.003, 1);
    pkg.position.set(px, 0.061, pz);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.085),
      new THREE.MeshStandardMaterial({ map: memFace, roughness: 0.62, metalness: 0.1, envMapIntensity: 0.5 }));
    face.rotation.x = -Math.PI / 2;
    face.position.set(px, 0.0672, pz);
    mem.add(pkg, face);
  }
  g.add(mem);

  const m2 = new THREE.Group();
  m2.name = 'm2';
  // M.2 2280:插座在板右前(世界 z≈0),SSD 向机身后方延伸,右风扇外侧让位
  const m2conn = LX.geo.rbox(0.045, 0.018, 0.2, mats.mosfet, 0.003, 1);
  m2conn.position.set(0.62, 0.062, 0.55);
  const m2pins = LX.geo.rbox(0.03, 0.005, 0.16, mats.gold, 0, 1);
  m2pins.position.set(0.635, 0.058, 0.55);
  const standoff = LX.geo.cyl(0.016, 0.018, M.mat(0x565d68, { metalness: 0.8, roughness: 0.3 }), 12);
  standoff.position.set(0.62, 0.06, -0.25);
  const ssd = LX.models.ssd.build();
  ssd.rotation.y = -Math.PI / 2;
  /* SSD 模型自带的板厚 2.8mm(真 2280 是 0.8mm)+ 器件 1.5mm,
   * 装进机身后顶面到 0.129,比 C 壳内面 0.104 高 2.5mm(静默穿插)。
   * 沿 y 压到 55%:整体 ≈2.4mm,落在插座上沿 0.083 之下。 */
  ssd.scale.y = 0.55;
  ssd.position.set(0.62, 0.068, 0.15);
  m2.add(m2conn, m2pins, standoff, ssd);
  g.add(m2);

  const romChip = LX.models.rom.chip();
  romChip.name = 'rom';
  romChip.scale.setScalar(0.9);
  romChip.position.set(1.32, 0.055, 0.38);
  romChip.rotation.y = Math.PI / 2;
  g.add(romChip);

  /* 无线模组与音频 codec 原来"浮"在板面上方 2mm(实测 wifi 0.080–0.093、
   * codec 0.078–0.104,而 PCB 顶面是 0.057)——两个子模型的局部原点不在底面。
   * 这里按各自实测高度回落到板面,顺带把 codec 从 0.104(> C 壳内面)压回腔内。 */
  const wifi = LX.models.wifi.buildCard();
  wifi.name = 'wifi';
  wifi.scale.setScalar(0.55);
  wifi.position.set(-0.587, 0.034, 0.0525);
  g.add(wifi);

  const codec = LX.models.audioCodec.buildChip();
  codec.name = 'codec';
  codec.scale.setScalar(0.55);
  codec.position.set(-1.26, 0.029, 0.3);
  g.add(codec);

  /* ----- 板缘 I/O 座(与墙板开孔逐一对齐;主板装配于世界 z=-0.53,
     local z = world z + 0.53。左墙 C×2+HDMI+A / 右墙 A+3.5mm) ----- */
  // R4:每个插座包成带 name 的组(接口子件入口),不改变几何与位置
  const mkRecept = (name, x, z, d, tongueD) => {
    const grp = new THREE.Group();
    grp.name = name;
    const shell = LX.geo.rbox(0.09, 0.05, d, mats.shell, 0.004, 1);
    shell.position.set(x, 0.055, z);
    const tg = LX.geo.rbox(0.05, 0.011, tongueD, mats.tongue, 0, 1);
    tg.position.set(x + Math.sign(x) * 0.012, 0.052, z);
    grp.add(shell, tg);
    g.add(grp);
    // 过桥:填满板缘到墙板的间隙
    const bridge = LX.geo.rbox(0.08, 0.045, d * 0.7, mats.tongue, 0, 1);
    bridge.position.set(Math.sign(x) * 1.52, 0.055, z);
    g.add(bridge);
  };
  mkRecept('port-tb4-l1', -1.44, -0.29, 0.096, 0.056);  // USB-C TB4 #1(左墙 z-0.82,充电口)
  mkRecept('port-tb4-l2', -1.44, -0.03, 0.096, 0.056);  // USB-C TB4 #2(左墙 z-0.56)
  mkRecept('port-hdmi', -1.44, 0.29, 0.152, 0.115);     // HDMI(左墙 z-0.24)
  mkRecept('port-usba-l', -1.44, 0.59, 0.13, 0.10);     // USB-A always-on(左墙 z+0.06)
  mkRecept('port-usba-r', 1.44, -0.19, 0.13, 0.10);     // USB-A(右墙 z-0.72)
  const jackGrp = new THREE.Group();
  jackGrp.name = 'port-jack';
  const jack = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 8, 18),
    M.mat(0x8a8f98, { metalness: 0.9, roughness: 0.3 }));
  jack.rotation.y = Math.PI / 2;
  jack.position.set(1.44, 0.055, 0.25);  // 3.5mm(右墙 z-0.28)
  const jackIn = LX.geo.cyl(0.016, 0.03, M.dark(), 12);
  jackIn.rotation.z = Math.PI / 2;
  jackIn.position.set(1.44, 0.055, 0.25);
  jackGrp.add(jack, jackIn);
  g.add(jackGrp);
  const jackBridge = LX.geo.rbox(0.08, 0.04, 0.07, mats.tongue, 0, 1);
  jackBridge.position.set(1.52, 0.055, 0.25);
  g.add(jackBridge);

  /* ----- 边缘连接器:电池 / 风扇 ×2 / 扬声器 ×2(F1:与内部线缆端点对齐,
     local z = world z + 0.53;电池座在板前缘中央,风扇座在内侧,扬声器座在两前角) ----- */
  const batConn = new THREE.Group();
  const bcBody = LX.geo.rbox(0.1, 0.02, 0.055, mats.socket, 0.003, 1);
  bcBody.position.set(-0.42, 0.062, 0.53);
  batConn.add(bcBody);
  const batPinT = [];
  for (let i = 0; i < 6; i++) batPinT.push({ p: [-0.46 + i * 0.016, 0.058, 0.53], r: [0, 0, 0] });
  batConn.add(LX.instanced.build(new THREE.BoxGeometry(0.008, 0.006, 0.03), mats.gold, batPinT));
  const chargeIc = LX.geo.rbox(0.12, 0.02, 0.1, M.chip(), 0.003, 1);
  chargeIc.position.set(-0.6, 0.06, 0.5);
  const fuse = LX.geo.rbox(0.07, 0.012, 0.024, mats.passiveSilver, 0.002, 1);
  fuse.position.set(-0.75, 0.058, 0.5);
  g.add(batConn, chargeIc, fuse);

  /* ----- E:充电区屏蔽罩 + 板边接地弹片(真机工艺痕迹) ----- */
  // 充电 IC / 保险丝 / 电池座 在真机上是被一块金属屏蔽罩盖住的
  const chgShield = LX.geo.rbox(0.5, 0.018, 0.16, mats.shell, 0.004, 1);
  chgShield.position.set(-0.58, 0.072, 0.5);
  const chgVentT = [];
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 2; j++)
      chgVentT.push({ p: [-0.76 + i * 0.08, 0.0815, 0.47 + j * 0.056], r: [0, 0, 0] });
  g.add(chgShield, LX.instanced.build(new THREE.BoxGeometry(0.032, 0.003, 0.018),
    M.mat(0x101318, { roughness: 0.7 }), chgVentT));
  // 板边接地弹片:一排斜翘的金属小舌片,压在屏蔽盖/墙板上
  const fingerT = [];
  for (let i = 0; i < 12; i++) {
    fingerT.push({ p: [-1.21 + i * 0.22, 0.062, 0.497], r: [-0.32, 0, 0] });
  }
  g.add(LX.instanced.build(new THREE.BoxGeometry(0.055, 0.004, 0.018), mats.gold, fingerT));

  /* 说明:原实现的 4 颗 "POST 诊断 QLED (CPU/DRAM/VGA/BOOT)" 与序列号条码
   * 均为虚构(该机没有这组诊断灯,序列号属可识别机器信息)。已删除;
   * 如后续取得同板照片证实,再按 placement 表补回。 */

  // 晶振 ×2 + 铁氧体磁珠
  for (const [cx, cz] of [[0.48, 0.02], [-1.18, -0.02]]) {
    const xtal = LX.geo.cyl(0.014, 0.024, M.mat(0xc9ccd2, { metalness: 0.9, roughness: 0.25 }), 14);
    xtal.rotation.z = Math.PI / 2;
    xtal.position.set(cx, 0.062, cz);
    g.add(xtal);
  }
  const ferrite = LX.geo.rbox(0.036, 0.024, 0.024, M.mat(0x14171c, { roughness: 0.7 }), 0.004, 1);
  ferrite.position.set(0.6, 0.062, -0.16);
  // 聚合物电容排(VRM 输出)
  for (let i = 0; i < 5; i++) {
    const pc = LX.geo.cyl(0.013, 0.02, M.mat(0x1f2329, { metalness: 0.4, roughness: 0.35 }), 12);
    pc.position.set(0.9 + i * 0.07, 0.06, 0.16);
    const pcMark = LX.geo.rbox(0.014, 0.002, 0.005, M.mat(0xc9ccd2, { metalness: 0.6, roughness: 0.4 }), 0, 1);
    pcMark.position.set(0.9 + i * 0.07, 0.071, 0.16);
    g.add(pc, pcMark);
  }
  // WiFi IPEX 天线座 ×2 + 测试点 TP ×6
  for (const [ix, iz] of [[-0.8, -0.25], [-0.8, -0.31]]) {
    const ipex = LX.geo.cyl(0.012, 0.008, mats.gold, 12);
    ipex.position.set(ix, 0.062, iz);
    g.add(ipex);
  }
  const tpT = [];
  for (let i = 0; i < 6; i++) tpT.push({ p: [-0.5 + i * 0.2, 0.056, -0.46], r: [0, 0, 0] });
  g.add(LX.instanced.build(new THREE.CylinderGeometry(0.009, 0.009, 0.004, 10), mats.gold, tpT));

  const fanConnT = [];
  for (const fx of [0.65, -0.65]) {
    const fanConn = LX.geo.rbox(0.06, 0.018, 0.05, mats.socket, 0.002, 1);
    fanConn.position.set(fx, 0.06, 0.03);
    g.add(fanConn);
    for (let i = 0; i < 4; i++) fanConnT.push({ p: [fx - 0.018 + i * 0.012, 0.058, 0.03], r: [0, 0, 0] });
  }
  g.add(LX.instanced.build(new THREE.BoxGeometry(0.007, 0.006, 0.026), mats.gold, fanConnT));

  for (const sx of [-1.15, 1.15]) {
    const spkConn = LX.geo.rbox(0.07, 0.018, 0.05, mats.socket, 0.002, 1);
    spkConn.position.set(sx, 0.06, 0.55);
    const spkPinT = [];
    for (let i = 0; i < 3; i++) spkPinT.push({ p: [sx - 0.02 + i * 0.02, 0.058, 0.55], r: [0, 0, 0] });
    g.add(spkConn, LX.instanced.build(new THREE.BoxGeometry(0.007, 0.006, 0.024), mats.gold, spkPinT));
  }

  /* ----- 补充元件:eDP 显示排线座 / 键盘·触控板 FPC 座 /
     USB-C 重定时器 / 耳放 / TPM 安全芯片 / M.2 固定螺丝 -----
   * 已删除:CR2032 纽扣电池(该机 RTC 形式未证实,不能凭空添加)。 */
  const edp = LX.geo.rbox(0.26, 0.02, 0.05, mats.socket, 0.003, 1);
  edp.position.set(-0.35, 0.06, -0.45); // 显示排线座:朝向铰链侧(避开风扇缺口)
  const edpRibbon = LX.geo.rbox(0.2, 0.004, 0.09, mats.tongue, 0, 1);
  edpRibbon.position.set(-0.35, 0.052, -0.50);
  const kbFpc = LX.geo.rbox(0.16, 0.018, 0.04, mats.socket, 0.002, 1);
  kbFpc.position.set(0.3, 0.06, 0.63); // 键盘 FPC 座:板前缘(朝键帽井)
  const tpFpc = LX.geo.rbox(0.12, 0.018, 0.04, mats.socket, 0.002, 1);
  tpFpc.position.set(-0.2, 0.06, 0.63); // 触控板 FPC 座:板前缘
  const retimer = LX.geo.rbox(0.12, 0.02, 0.12, M.chip(), 0.003, 1);
  retimer.position.set(1.3, 0.06, 0.05);
  const headAmp = LX.geo.rbox(0.1, 0.018, 0.1, M.chip(), 0.003, 1);
  headAmp.position.set(-1.02, 0.06, 0.44);
  const tpm = LX.geo.rbox(0.08, 0.016, 0.08, M.chip(), 0.003, 1);
  tpm.position.set(0.0, 0.058, 0.44);
  const m2Screw = LX.geo.cyl(0.012, 0.006, M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 }), 12);
  m2Screw.position.set(0.62, 0.075, -0.23);
  g.add(edp, edpRibbon, kbFpc, tpFpc, retimer, headAmp, tpm, m2Screw);

  /* ----- 贴片阻容矩阵(0402/0603 比例,分簇 + 扰动) ----- */
  const rnd2 = LX.textures.random(99);
  const mkPassiveRow = (cx, cz, n, gap, axis) => {
    const arr = [];
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * gap;
      arr.push({
        p: axis === 'x'
          ? [cx + off + (rnd2() - 0.5) * 0.006, 0.054, cz + (rnd2() - 0.5) * 0.01]
          : [cx + (rnd2() - 0.5) * 0.01, 0.054, cz + off + (rnd2() - 0.5) * 0.006],
        r: [0, axis === 'x' ? (rnd2() - 0.5) * 0.2 : Math.PI / 2 + (rnd2() - 0.5) * 0.2, 0],
        s: 0.85 + rnd2() * 0.3,
      });
    }
    return arr;
  };
  const silverT = [
    ...mkPassiveRow(0, 0.03, 10, 0.032, 'x'),      // CPU BGA 下缘
    ...mkPassiveRow(-0.62, -0.30, 9, 0.036, 'x'),  // GPU 后缘
    ...mkPassiveRow(1.05, 0.12, 5, 0.03, 'z'),     // VRM
    ...mkPassiveRow(0.42, -0.02, 6, 0.03, 'x'),    // PCH 上缘
    ...mkPassiveRow(-0.5, 0.1, 6, 0.032, 'x'),     // LPDDR 上缘
    ...mkPassiveRow(-1.26, 0.12, 5, 0.03, 'x'),    // Codec 上缘
    ...mkPassiveRow(0.48, 0.32, 5, 0.034, 'x'),    // M.2 旁
    ...mkPassiveRow(1.2, 0.24, 4, 0.03, 'z'),      // BIOS 旁
    ...mkPassiveRow(-0.9, 0.4, 6, 0.03, 'x'),      // WiFi/Codec 间
  ];
  g.add(LX.instanced.build(new THREE.BoxGeometry(0.024, 0.009, 0.013), mats.passiveSilver, silverT));
  const darkT = [
    ...mkPassiveRow(0, 0.05, 10, 0.032, 'x'),
    ...mkPassiveRow(-0.62, -0.28, 9, 0.036, 'x'),
    ...mkPassiveRow(0.95, 0.12, 5, 0.03, 'z'),
    ...mkPassiveRow(0.42, -0.04, 6, 0.03, 'x'),
    ...mkPassiveRow(-0.5, 0.08, 6, 0.032, 'x'),
    ...mkPassiveRow(-1.26, 0.1, 5, 0.03, 'x'),
    ...mkPassiveRow(0.48, 0.30, 5, 0.034, 'x'),
    ...mkPassiveRow(1.14, 0.24, 4, 0.03, 'z'),
    ...mkPassiveRow(-0.9, 0.38, 6, 0.03, 'x'),
  ];
  g.add(LX.instanced.build(new THREE.BoxGeometry(0.024, 0.009, 0.013), mats.passiveDark, darkT));

  /* ----- R4:按 data 的 6 个簇补 0402 级阻容(≈200 颗) -----
   * 一块 8 层板上"看起来密"的主要就是这些去耦/ESD 小件:
   * CPU 底部去耦、VRM 输入输出、接口 ESD、EC/FPC 周边。
   * 尺寸取 1.0×0.5×0.45mm(0402),方位随机 0/90°。 */
  const clT = [];
  for (const cl of (LX.pcbLayout.passiveClusters || [])) {
    const r3 = LX.textures.random(cl.seed || 5);
    for (let i = 0; i < cl.n; i++) {
      clT.push({
        p: [(cl.x + (r3() - 0.5) * cl.w) / 100, 0.0535, (cl.z + (r3() - 0.5) * cl.d) / 100],
        r: [0, r3() < 0.5 ? 0 : Math.PI / 2, 0],
        s: 0.85 + r3() * 0.35,
      });
    }
  }
  g.add(LX.instanced.build(new THREE.BoxGeometry(0.010, 0.0045, 0.005), mats.passiveSilver, clT));

  /* ----- R4:新增 5 个器件在**板上的实体**(否则它们的入口只能是悬空光环) -----
   * 这 5 个是各自节点的入口标记(marker),同时补上主板的器件密度:
   * PMIC / 时钟(晶振+时钟缓冲)/ EC / 充电 IC / 霍尔片。 */
  const newChips = [
    ['pmic', -0.30, 0.30, 0.18, 0.02, 0.16, 0x1a1e24],       // 电源管理
    ['clocktree', -0.52, -0.30, 0.14, 0.018, 0.12, 0x1c2128], // 时钟缓冲 + 旁边晶振
    ['ecmatrix', 0.24, 0.40, 0.16, 0.018, 0.14, 0x171b21],    // 嵌入式控制器
    ['chargeric', -0.62, 0.40, 0.18, 0.02, 0.15, 0x191d23],   // 充电 IC
    ['hallsensor', 0.40, 0.46, 0.07, 0.012, 0.05, 0x14181e],  // 霍尔片(前缘中点附近)
  ];
  for (const [nm, cx, cz, cw, ch, cd, col] of newChips) {
    const body = LX.geo.rbox(cw, ch, cd, M.mat(col, { roughness: 0.45, metalness: 0.3, roughnessMap: LX.textures.grain() }), 0.003, 1);
    body.position.set(cx, 0.055 + ch / 2, cz);
    const grp = new THREE.Group();
    grp.name = nm;
    grp.add(body);
    // 引脚焊盘(两排,视觉上像真的 QFN)
    for (let i = 0; i < 5; i++) {
      const px = cx - cw / 2 + (i + 0.5) * (cw / 5);
      for (const dz of [-1, 1]) {
        const pad = LX.geo.rbox(cw / 9, 0.002, 0.012, mats.gold, 0, 1);
        pad.position.set(px, 0.0555, cz + dz * (cd / 2 + 0.008));
        grp.add(pad);
      }
    }
    // 1 脚丝印点
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 10), M.mat(0xd8dee6, { roughness: 0.6 }));
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(cx - cw / 2 - 0.012, 0.0556, cz - cd / 2 - 0.012);
    grp.add(dot);
    g.add(grp);
  }
  // 时钟区的晶振金属壳(与 clocktree 节点对应)
  const xtal = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.024, 18),
    M.mat(0xb9bec6, { metalness: 0.9, roughness: 0.28 }));
  xtal.position.set(-0.66, 0.067, -0.30);
  g.add(xtal);

  /* 屏蔽罩 ×2:无线模组 + 电源区。0.2mm 薄壁盒 + 顶面"屏蔽罩"特征的浅压痕,
   * 真机上这两处一定有罩(射频/EMI),有依据。 */
  const canMat = M.mat(0x9aa2ad, { metalness: 0.85, roughness: 0.42, envMapIntensity: 1.0 });
  for (const [cx, cz, cw, cd] of [[-0.587, 0.0525, 0.2, 0.17], [1.06, 0.2, 0.24, 0.2]]) {
    const can = LX.geo.rbox(cw, 0.024, cd, canMat, 0.004, 1);
    can.position.set(cx, 0.067, cz);
    const seam = LX.geo.rbox(cw * 0.86, 0.002, cd * 0.86, M.mat(0x707880, { metalness: 0.8, roughness: 0.5 }), 0.001, 1);
    seam.position.set(cx, 0.0795, cz);
    g.add(can, seam);
  }


  // ----- 细节层:屏蔽罩/排线座/测试点/LED/硅脂垫/丝印(已剔除虚构件) -----
  g.add(LX.models.boardDetail.buildAll(mats));

  // ----- 细节层二期:DrMOS/保险丝/晶振/十字螺丝(已删除实体铜管走线与随机过孔) -----
  g.add(LX.models.boardDetail2.buildAll(mats));

  // 材质动画契约:VRM 区域的 MOSFET 闪烁只是教学指示,不改变装配
  g.userData.animatedMats = [mats.mosfet];
  g.userData.tick = (dt, t) => {
    const on = Math.sin(t * 26) > 0;
    mats.mosfet.emissive.setHex(on ? 0x2a5a78 : 0x0a1218);
    mats.mosfet.emissiveIntensity = on ? 0.9 : 0.15;
  };

  /* ----- 翻面(D8):背面无同板资料,翻面后只呈现裸板背面 + 明示缺口 ----- */
  const backCv = document.createElement('canvas');
  backCv.width = 512; backCv.height = 96;
  const bg = backCv.getContext('2d');
  bg.fillStyle = 'rgba(18,22,28,0.92)';
  bg.fillRect(0, 0, 512, 96);
  bg.strokeStyle = '#ffd75e'; bg.lineWidth = 3;
  bg.strokeRect(2, 2, 508, 92);
  bg.fillStyle = '#ffd75e';
  bg.font = 'bold 26px "Microsoft YaHei", monospace';
  bg.textAlign = 'center';
  bg.fillText('背面资料未取得', 256, 40);
  bg.fillStyle = '#c9d2dc';
  bg.font = '18px "Microsoft YaHei", monospace';
  bg.fillText('同板背面高清 / FRU 未锁定 · 不绘制推测走线', 256, 72);
  /* 原来这里有一块浮在板上的"背面资料未取得"提示牌(用户看到的就是它)。
   * 现在背面贴图自己带水印与说明,提示牌取消 —— 板上不再压一块"弹窗"。 */
  /* 背面贴图:只画"由封装类型/连接器位置可推断"的东西,不画推测走线:
   *  ① CPU 焊球阵列(FCBGA1744 —— 封装类型已知,阵列按球数排布,标注为推断);
   *  ② 板边叠层带(8 层,板厚 1.0mm 已知);
   *  ③ 已知连接器位置的焊尾/加固焊盘;
   *  ④ 整面水印,明确"无同板背面资料"。
   * 这样翻面不再是"一块空绿板 + 一句没资料",而是可讲的焊接面。 */
  const pcbBackTex = (() => {
    const L = window.LX.pcbLayout;
    const W2 = 2048, H2 = Math.round(2048 * BD / BW);
    const cv = document.createElement('canvas');
    cv.width = W2; cv.height = H2;
    const c2 = cv.getContext('2d');
    const PX2 = W2 / (BW * 100);
    const X2 = (mm) => (mm / 100 + BW / 2) / BW * W2;
    const Y2 = (mm) => (BD / 2 - mm / 100) / BD * H2;
    c2.fillStyle = '#0e3520';
    c2.fillRect(0, 0, W2, H2);
    // ① CPU BGA 球阵:35×24mm 封装,0.4mm 球径、0.65mm 节距 → 53×36 ≈ 1900 点(FCBGA1744 级)
    const cpu = (L.parts || []).find((p) => p.id === 'U-CPU') || { x: 0, z: -8, w: 35, d: 24 };
    const pitch = 0.65, r = 0.19;
    c2.fillStyle = 'rgba(206,196,160,0.85)';
    let balls = 0;
    for (let x = -cpu.w / 2 + 1.6; x <= cpu.w / 2 - 1.6; x += pitch) {
      for (let z = -cpu.d / 2 + 1.6; z <= cpu.d / 2 - 1.6; z += pitch) {
        // 中央留空(电源/地过孔簇不排球)
        if (Math.abs(x) < 3.2 && Math.abs(z) < 3.2) continue;
        c2.beginPath();
        c2.arc(X2(cpu.x + x), Y2(cpu.z + z), Math.max(r * PX2, 1.1), 0, 7);
        c2.fill();
        balls++;
      }
    }
    // 底填胶轮廓
    c2.strokeStyle = 'rgba(120,150,120,0.55)';
    c2.lineWidth = 2;
    c2.strokeRect(X2(cpu.x - cpu.w / 2 - 0.8), Y2(cpu.z + cpu.d / 2 + 0.8), (cpu.w + 1.6) * PX2, (cpu.d + 1.6) * PX2);
    // ② 板边叠层带(8 层,1.0mm):沿四条边画分层细线
    const band = 2.2;
    c2.strokeStyle = 'rgba(180,160,110,0.55)';
    c2.lineWidth = 1.2;
    for (let i = 1; i < 8; i++) {
      const t = (i / 8) * band;
      c2.strokeRect(X2(-BW * 50 + t), Y2(BD * 50 - t), (BW * 100 - 2 * t) * PX2, (BD * 100 - 2 * t) * PX2 * 0);
    }
    c2.strokeStyle = 'rgba(196,176,120,0.7)';
    c2.lineWidth = 1.6;
    c2.strokeRect(X2(-BW * 50 + 0.6), Y2(BD * 50 - 0.6), (BW * 100 - 1.2) * PX2, (BD * 100 - 1.2) * PX2);
    // ③ 连接器焊尾:已知器件位置画双排焊盘
    c2.fillStyle = 'rgba(200,168,92,0.85)';
    for (const p of (L.parts || [])) {
      if (p.kind !== 'connector' && p.kind !== 'module') continue;
      for (let i = 0; i < 8; i++) {
        const px = p.x - p.w / 2 + (i + 0.5) * (p.w / 8);
        c2.fillRect(X2(px) - 2, Y2(p.z + p.d / 2 + 1.2), 4, 5);
        c2.fillRect(X2(px) - 2, Y2(p.z - p.d / 2 - 1.2) - 5, 4, 5);
      }
    }
    // ④ 水印
    c2.save();
    c2.translate(W2 / 2, H2 / 2);
    c2.rotate(-0.06);
    c2.fillStyle = 'rgba(220,228,214,0.10)';
    c2.font = `700 ${Math.round(9 * PX2)}px "Microsoft YaHei", monospace`;
    c2.textAlign = 'center';
    c2.fillText('背面 · 无同板资料', 0, 0);
    c2.font = `600 ${Math.round(4.4 * PX2)}px "Microsoft YaHei", monospace`;
    c2.fillText('仅示封装焊球阵列 / 板边叠层 / 连接器焊尾', 0, 11 * PX2);
    c2.restore();
    const t2 = new THREE.CanvasTexture(cv);
    t2.encoding = THREE.sRGBEncoding;
    t2.anisotropy = 8;
    t2.repeat.set(1 / BW, 1 / BD);
    t2.offset.set(0.5, 0.5);
    return t2;
  })();
  const pcbFaceMat = board.material; // 正面:PCB 数据贴图(线束/丝印/器件轮廓)
  // 背面:同一套贴图坐标,换成"可推断结构"贴图(不是空绿板)
  const pcbBackMat = new THREE.MeshStandardMaterial({
    map: pcbBackTex, color: 0xffffff, metalness: 0.18, roughness: 0.62,
  });
  g.userData.setFlipped = (on) => {
    g.rotation.x = on ? Math.PI : 0;
    board.material = on ? pcbBackMat : pcbFaceMat;

  };
  return g;
};
