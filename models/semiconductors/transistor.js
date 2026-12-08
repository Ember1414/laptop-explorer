/* ============================================================
 * models/semiconductors/transistor.js — 晶体管:MOSFET 主体 + PN 结基础对照
 * E07 修正:现代 CPU 的开关器件是 MOSFET(栅控沟道),PN 结只是它的
 * 物理基础之一。本节点三段式:
 *   [PN 结](基础对照,原模型保留)→ [MOSFET 剖面](栅压开关沟道)
 *   → [CMOS 反相器](PMOS+NMOS 互补输出)。
 * 工艺节点(Intel 7 等)是命名规则,不直接当作结构尺寸展示。
 * UI:data-node="transistor"(MOS 栅压滑块 + CMOS 输入切换 + PN 电压滑块)
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.transistor = {};

const MTR = LX.materials;

function tLabel(text, color, scale) {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 80;
  const g = c.getContext('2d');
  g.font = 'bold 36px "Segoe UI", "Microsoft YaHei", monospace';
  g.textAlign = 'center';
  g.fillStyle = color;
  g.fillText(text, 160, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scale || 1.0, (scale || 1.0) * 0.25, 1);
  return sp;
}

/* ---------- 第一段:PN 结(基础对照,原几何原样保留) ---------- */
LX.models.transistor.buildPN = function () {
  const g = new THREE.Group();

  // P 区 / N 区(半透明掺杂半导体)
  const pBlock = LX.geo.rbox(0.95, 0.5, 0.95,
    MTR.mat(0x7a4a4a, { metalness: 0.1, roughness: 0.5, transparent: true, opacity: 0.55 }), 0.01, 1);
  pBlock.position.set(-0.55, 0.31, 0);
  const nBlock = LX.geo.rbox(0.95, 0.5, 0.95,
    MTR.mat(0x4a5a7a, { metalness: 0.1, roughness: 0.5, transparent: true, opacity: 0.55 }), 0.01, 1);
  nBlock.position.set(0.55, 0.31, 0);
  g.add(pBlock, nBlock);

  // 耗尽层(宽度随电压变化,scale.x 控制)
  const dep = LX.geo.rbox(1, 0.54, 1.0,
    new THREE.MeshStandardMaterial({
      color: 0xc8b060, transparent: true, opacity: 0.30, roughness: 0.3,
      emissive: 0x66501c, emissiveIntensity: 0.35,
    }), 0, 1);
  dep.position.set(0, 0.31, 0);
  g.add(dep);

  // 电极
  const anode = LX.geo.rbox(0.06, 0.16, 0.3, MTR.mat(0xc9a227, { metalness: 0.9, roughness: 0.3 }), 0, 1);
  anode.position.set(-1.06, 0.35, 0);
  const cathode = anode.clone();
  cathode.position.x = 1.06;
  g.add(anode, cathode);

  // 对照展台:微型电子管('vacuumtube' 子节点入口,真实几何替代发光球)
  const vtBase = LX.geo.rbox(0.3, 0.03, 0.24, MTR.mat(0x23272e, { metalness: 0.5, roughness: 0.45 }), 0.008, 1);
  vtBase.position.set(0.95, 0.045, 0.6);
  const vtGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbfd8e8, transparent: true, opacity: 0.22, roughness: 0.05,
    clearcoat: 1, clearcoatRoughness: 0.1, metalness: 0, side: THREE.DoubleSide,
  });
  const vtGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 18, 1, true), vtGlassMat);
  vtGlass.position.set(0.95, 0.21, 0.6);
  const vtDome = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), vtGlassMat);
  vtDome.position.set(0.95, 0.36, 0.6);
  const vtPlate = LX.geo.cyl(0.05, 0.1, MTR.mat(0x565d68, { metalness: 0.8, roughness: 0.3 }), 14);
  vtPlate.position.set(0.95, 0.13, 0.6);
  const vtFil = LX.geo.cyl(0.008, 0.2, MTR.mat(0xc9a06a, { metalness: 0.7, roughness: 0.3, emissive: 0xff8030, emissiveIntensity: 1.2 }), 8);
  vtFil.position.set(0.95, 0.16, 0.6);
  const vtLab = tLabel('对照 · 电子管', '#8fd4ff', 0.62);
  vtLab.position.set(0.95, 0.54, 0.6);
  const vtGrp = new THREE.Group();
  vtGrp.name = 'vacuumtube';
  vtGrp.add(vtBase, vtGlass, vtDome, vtPlate, vtFil, vtLab);
  g.add(vtGrp);

  // 标签
  const lP = tLabel('P 区(空穴)', '#ff9a9a', 0.9); lP.position.set(-0.62, 0.72, 0);
  const lN = tLabel('N 区(电子)', '#9ab8ff', 0.9); lN.position.set(0.62, 0.72, 0);
  const lDep = tLabel('耗尽层', '#ffe08a', 0.7); lDep.position.set(0, 0.74, 0);
  g.add(lP, lN, lDep);

  /* ----- 载流子 ----- */
  const NE = 14, NH = 12;
  const eMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x4fa8ff, emissiveIntensity: 2.0, roughness: 0.3 });
  const hMat = new THREE.MeshStandardMaterial({ color: 0xff6a6a, emissive: 0xff3030, emissiveIntensity: 1.6, roughness: 0.35 });
  const eMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 10, 10), eMat, NE);
  const hMesh = new THREE.InstancedMesh(new THREE.TorusGeometry(0.045, 0.016, 8, 16), hMat, NH);
  hMesh.rotation.x = Math.PI / 2; // 空穴环面向上(展示"空位"感)
  g.add(eMesh, hMesh);
  const rnd = LX.textures.random(64);
  const electrons = [], holes = [];
  for (let i = 0; i < NE; i++)
    electrons.push({ x: 0.15 + rnd() * 0.75, z: (rnd() - 0.5) * 0.7, ph: rnd() });
  for (let i = 0; i < NH; i++)
    holes.push({ x: -0.15 - rnd() * 0.75, z: (rnd() - 0.5) * 0.7, ph: rnd() });

  // 复合闪光池
  const flashes = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, depthWrite: false }));
    g.add(f);
    flashes.push({ mesh: f, t: 1 });
  }

  /* ----- 状态 ----- */
  let V = 0.6;          // 外加电压:-5(反偏)..0.8(正偏)
  let auto = true, autoT = 0;
  const depletionW = () => Math.min(Math.max(0.34 - 0.26 * V, 0.12), 1.25);
  const driftSpeed = () => V > 0 ? 0.16 + V * 0.22 : 0;

  const d4 = new THREE.Object3D();

  g.userData.tick = (dt, t) => {
    // 自动演示:正偏/零偏/反偏 轮播
    if (auto) {
      autoT += dt;
      if (autoT > 6) { autoT = 0; V = V > 0 ? (Math.random() < 0.3 ? 0 : -4) : 0.65; }
    }
    const w = depletionW();
    dep.scale.x = w;
    const edgeL = -w / 2, edgeR = w / 2;
    const spd = driftSpeed();

    // 电子:N 区 → 正偏时向左扩散进耗尽层
    for (let i = 0; i < NE; i++) {
      const e = electrons[i];
      if (V > 0) {
        e.x -= spd * dt * (0.6 + 0.4 * Math.sin(t * 3 + e.ph * 6));
        if (e.x < edgeR * 0.5 && e.x > edgeL * 1.4) {
          // 在耗尽层内寻找空穴复合
          for (const h of holes) {
            const dx = Math.abs(h.x - e.x), dz = Math.abs(h.z - e.z);
            if (dx < 0.1 && dz < 0.12) {
              // 复合:闪光消失
              const f = flashes.find(ff => ff.t >= 1);
              if (f) { f.mesh.position.set((e.x + h.x) / 2, 0.36, (e.z + h.z) / 2); f.t = 0; }
              e.x = 0.2 + Math.random() * 0.7;  // 重生回 N 区
              h.x = -0.2 - Math.random() * 0.7; // 空穴重生回 P 区
              break;
            }
          }
        }
        if (e.x < -0.95) e.x = 0.2 + Math.random() * 0.7; // 越过 P 区边界(持续正偏)
      } else {
        // 反偏:被拉回 N 区深处
        e.x += Math.min(Math.abs(V) * 0.06, 0.3) * dt * 2;
        if (e.x > 0.9) e.x = 0.2 + Math.random() * 0.6;
      }
      e.x = Math.min(Math.max(e.x, -0.92), 0.92);
      d4.position.set(e.x, 0.36 + Math.sin(t * 2.5 + e.ph * 6) * 0.03, e.z);
      d4.updateMatrix();
      eMesh.setMatrixAt(i, d4.matrix);
    }
    // 空穴:P 区 → 正偏时向右扩散
    for (let i = 0; i < NH; i++) {
      const h = holes[i];
      if (V > 0) {
        h.x += spd * dt * (0.6 + 0.4 * Math.sin(t * 2.6 + h.ph * 6));
        if (h.x > -0.95) h.x = Math.min(h.x, -0.15);
        if (h.x > 0.85) h.x = -0.2 - Math.random() * 0.7;
      } else {
        h.x -= Math.min(Math.abs(V) * 0.06, 0.3) * dt * 2;
        if (h.x < -0.9) h.x = -0.2 - Math.random() * 0.6;
      }
      h.x = Math.min(Math.max(h.x, -0.92), 0.92);
      d4.position.set(h.x, 0.36 + Math.sin(t * 2 + h.ph * 6) * 0.03, h.z);
      d4.updateMatrix();
      hMesh.setMatrixAt(i, d4.matrix);
    }
    eMesh.instanceMatrix.needsUpdate = true;
    hMesh.instanceMatrix.needsUpdate = true;

    // 复合闪光衰减
    for (const f of flashes) {
      if (f.t < 1) {
        f.t += dt * 2.4;
        f.mesh.material.opacity = Math.max(0, 1 - f.t) * 0.9;
        f.mesh.scale.setScalar(1 + f.t * 2.2);
      }
    }

    // 耗尽层标签跟随宽度
    const el = document.getElementById('pn-status');
    if (el) {
      el.textContent = V > 0.05
        ? `正偏 ${V.toFixed(1)}V:耗尽层变窄(${w.toFixed(2)}),载流子跨过结区复合 — 电流导通`
        : V < -0.05
          ? `反偏 ${V.toFixed(1)}V:耗尽层变宽(${w.toFixed(2)}),载流子被拉回 — 几乎不导通`
          : `零偏:扩散与漂移达到平衡,耗尽层宽度 ${w.toFixed(2)}`;
    }
  };

  g.userData.api = {
    setV(v) { V = Math.min(Math.max(v, -5), 0.8); auto = false; autoT = 0; },
    resumeAuto() { auto = true; },
    get V() { return V; },
  };
  return g;
};

/* ---------- 第二段:MOSFET 剖面(栅控沟道,现代 CPU 的开关器件) ----------
 * P 衬底 + 两块 N+ 源/漏 + 栅氧化层 + 多晶硅栅。
 * Vg > Vth(≈0.4V,模拟值):衬底表面反型出电子沟道 → S→D 导通;
 * Vg < Vth:无沟道,源漏之间仅剩反向 PN 结,截止。 */
LX.models.transistor.buildMOS = function () {
  const g = new THREE.Group();
  const VTH = 0.4;

  const pSub = LX.geo.rbox(1.35, 0.5, 0.95,
    MTR.mat(0x5a6a8a, { metalness: 0.1, roughness: 0.5, transparent: true, opacity: 0.5 }), 0.01, 1);
  pSub.position.y = 0.31;
  const nWellMat = MTR.mat(0x3a7a5a, { metalness: 0.15, roughness: 0.45, transparent: true, opacity: 0.72 });
  const src = LX.geo.rbox(0.34, 0.34, 0.92, nWellMat, 0.008, 1);
  src.position.set(-0.48, 0.44, 0);
  const drn = src.clone();
  drn.position.x = 0.48;
  g.add(pSub, src, drn);

  // 栅氧(超薄黄条)+ 多晶硅栅
  const ox = LX.geo.rbox(0.4, 0.018, 0.94,
    MTR.mat(0xc8b060, { metalness: 0.2, roughness: 0.3 }), 0, 1);
  ox.position.set(0, 0.585, 0);
  const gate = LX.geo.rbox(0.46, 0.07, 0.98,
    MTR.mat(0x6a7078, { metalness: 0.85, roughness: 0.28 }), 0.004, 1);
  gate.position.set(0, 0.63, 0);
  g.add(ox, gate);

  // 沟道(反型层:Vg>Vth 时出现,亮度/不透明度随过驱动电压增强)
  const chMat = new THREE.MeshStandardMaterial({
    color: 0x9fdcff, emissive: 0x3fb8ff, emissiveIntensity: 0.2,
    transparent: true, opacity: 0.12, roughness: 0.3, depthWrite: false,
  });
  const channel = LX.geo.rbox(0.36, 0.02, 0.9, chMat, 0, 1);
  channel.position.set(0, 0.555, 0);
  g.add(channel);

  // 电极引出:S / G / D
  const mkPad = (x, h) => LX.geo.rbox(0.1, h, 0.3, MTR.mat(0xc9a227, { metalness: 0.9, roughness: 0.3 }), 0.004, 1);
  const sPad = mkPad(-0.55, 0.2); sPad.position.set(-0.55, 0.66, 0);
  const dPad = mkPad(0.55, 0.2); dPad.position.set(0.55, 0.66, 0);
  const gPad = mkPad(0, 0.12); gPad.position.set(0, 0.71, 0);
  g.add(sPad, dPad, gPad);

  // 标签
  const lS = tLabel('源 S (N+)', '#9ad8b8', 0.52); lS.position.set(-0.52, 0.92, 0);
  const lG = tLabel('栅 G', '#cfe0ee', 0.44); lG.position.set(0, 1.06, 0);
  const lD = tLabel('漏 D (N+)', '#9ad8b8', 0.52); lD.position.set(0.52, 0.92, 0);
  const lSub = tLabel('P 衬底', '#9ab0e0', 0.46); lSub.position.set(0, 0.1, 0.62);
  g.add(lS, lG, lD, lSub);

  // 沟道电子(S→D)
  const NE = 12;
  const eMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x4fa8ff, emissiveIntensity: 2.0, roughness: 0.3 });
  const eMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 8), eMat, NE);
  eMesh.frustumCulled = false;
  g.add(eMesh);
  const rnd = LX.textures.random(77);
  const es = [];
  for (let i = 0; i < NE; i++) es.push({ x: -0.42 + i * (0.84 / NE), z: (rnd() - 0.5) * 0.66, ph: rnd() });
  const d4 = new THREE.Object3D();

  const st = { vg: 0, auto: true, autoT: 0 };

  g.userData.tick = (dt, t) => {
    if (st.auto) {
      st.autoT += dt;
      if (st.autoT > 5) { st.autoT = 0; st.vg = st.vg > VTH ? -1.5 : 1.2; }
    }
    const over = st.vg - VTH;
    const ch = Math.min(Math.max(over / 0.5, 0), 1);
    chMat.opacity = 0.1 + 0.72 * ch;
    chMat.emissiveIntensity = 0.2 + 1.6 * ch;
    for (let i = 0; i < NE; i++) {
      const e = es[i];
      if (ch > 0.02) {
        e.x += (0.1 + ch * 0.55) * dt * (0.7 + 0.3 * Math.sin(t * 4 + e.ph * 6));
        if (e.x > 0.45) e.x = -0.44;
      }
      d4.position.set(e.x, 0.555 + Math.sin(t * 3 + e.ph * 6) * 0.012, e.z);
      d4.updateMatrix();
      eMesh.setMatrixAt(i, d4.matrix);
    }
    eMesh.count = ch > 0.02 ? NE : 0; // 关断时电子隐藏
    eMesh.instanceMatrix.needsUpdate = true;
    const el = document.getElementById('mos-status');
    if (el) {
      const base = st.vg > VTH
        ? `Vg=${st.vg.toFixed(1)}V > Vth≈0.4V:表面反型出电子沟道,源漏导通`
        : `Vg=${st.vg.toFixed(1)}V < Vth≈0.4V:无沟道,源漏截止`;
      el.textContent = g.userData.cmosText ? base + ' · ' + g.userData.cmosText : base;
    }
  };

  g.userData.mosState = st;
  g.userData.VTH = VTH;
  return g;
};

/* ---------- 第三段:CMOS 反相器(PMOS + NMOS 互补) ----------
 * 输入 1 → NMOS 导通拉低输出(0);输入 0 → PMOS 导通拉高输出(1)。
 * 简化竖排示意:顶轨 VDD → PMOS → 输出节点(灯)→ NMOS → 底轨 GND。 */
LX.models.transistor.buildCMOS = function () {
  const g = new THREE.Group();
  const mk = (w, h, d, mat, x, y, z) => { const m = LX.geo.rbox(w, h, d, mat, 0.004, 1); m.position.set(x, y, z); return m; };
  const mP = MTR.mat(0x8a4a52, { metalness: 0.2, roughness: 0.5 });
  const mN = MTR.mat(0x3a5a8a, { metalness: 0.2, roughness: 0.5 });
  const mM = MTR.mat(0xc9a227, { metalness: 0.9, roughness: 0.3 });

  g.add(mk(0.9, 0.03, 0.5, MTR.mat(0x8a2a2a, { roughness: 0.5 }), 0, 1.06, 0));  // VDD
  g.add(mk(0.9, 0.03, 0.5, MTR.mat(0x20242a, { roughness: 0.6 }), 0, 0.06, 0)); // GND
  // PMOS(上)/ NMOS(下):体 + 栅
  g.add(mk(0.34, 0.3, 0.44, mP, 0, 0.82, 0));
  g.add(mk(0.34, 0.3, 0.44, mN, 0, 0.34, 0));
  g.add(mk(0.08, 0.34, 0.48, mM, 0, 0.965, 0));
  g.add(mk(0.08, 0.34, 0.48, mM, 0, 0.475, 0));
  // 输入轨(竖)连两栅;输出节点(竖)+ 灯
  g.add(mk(0.05, 0.52, 0.12, mM, -0.42, 0.72, 0));
  g.add(mk(0.3, 0.05, 0.12, mM, -0.27, 0.965, 0));
  g.add(mk(0.3, 0.05, 0.12, mM, -0.27, 0.475, 0));
  g.add(mk(0.05, 0.62, 0.12, mM, 0.32, 0.56, 0));
  g.add(mk(0.3, 0.05, 0.12, mM, 0.17, 0.82, 0));
  g.add(mk(0.3, 0.05, 0.12, mM, 0.17, 0.34, 0));
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x222831, emissive: 0x33ff88, emissiveIntensity: 0.15, roughness: 0.4 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), lampMat);
  lamp.position.set(0.32, 0.56, 0.3);
  g.add(lamp);
  const lIn = tLabel('输入', '#cfe0ee', 0.42); lIn.position.set(-0.62, 1.2, 0);
  const lOut = tLabel('输出', '#8fe3b8', 0.42); lOut.position.set(0.34, 1.2, 0);
  const lP2 = tLabel('PMOS', '#ff9a9a', 0.4); lP2.position.set(0.55, 0.86, 0);
  const lN2 = tLabel('NMOS', '#9ab8ff', 0.4); lN2.position.set(0.55, 0.3, 0);
  g.add(lIn, lOut, lP2, lN2);

  // 电流路径辉光(NMOS 通路 / PMOS 通路)
  const pathN = mk(0.16, 0.5, 0.08, new THREE.MeshBasicMaterial({ color: 0x3fb8ff, transparent: true, opacity: 0, depthWrite: false }), 0, 0.32, 0.22);
  const pathP = mk(0.16, 0.5, 0.08, new THREE.MeshBasicMaterial({ color: 0xff7a6a, transparent: true, opacity: 0, depthWrite: false }), 0, 0.86, 0.22);
  g.add(pathN, pathP);

  const st = { input: 1 };
  g.userData.tick = (dt) => {
    const target = st.input === 1 ? 0 : 1; // 反相输出
    const e = 1 - Math.pow(0.0025, dt); // 平滑
    lampMat.emissiveIntensity += (target * 2.2 - lampMat.emissiveIntensity) * e;
    pathN.material.opacity += ((st.input === 1 ? 0.55 : 0) - pathN.material.opacity) * e;
    pathP.material.opacity += ((st.input === 0 ? 0.55 : 0) - pathP.material.opacity) * e;
  };
  g.userData.cmosState = st;
  return g;
};

/* ---------- 组合根:底板 + 三段 + 统一 API ---------- */
LX.models.transistor.build = function () {
  const g = new THREE.Group();

  // 基板(三段式:PN 对照 | MOSFET | CMOS)
  const sub = LX.geo.rbox(4.9, 0.06, 1.5, MTR.pcb(), 0.014, 2);
  sub.position.y = 0.03;
  g.add(sub);

  const pn = LX.models.transistor.buildPN();
  pn.position.x = -1.62;
  const mos = LX.models.transistor.buildMOS();
  mos.position.x = 0.55;
  const cmos = LX.models.transistor.buildCMOS();
  cmos.position.x = 2.35;
  g.add(pn, mos, cmos);

  const segL = tLabel('PN 结(基础对照)', '#ffe08a', 0.62); segL.position.set(-1.62, 1.32, 0);
  const segM = tLabel('MOSFET(栅控开关)', '#9fdcff', 0.62); segM.position.set(0.55, 1.32, 0);
  const segC = tLabel('CMOS 反相器', '#8fe3b8', 0.58); segC.position.set(2.35, 1.32, 0);
  g.add(segL, segM, segC);

  const mosVTH = mos.userData.VTH;
  g.userData.tick = (dt, t) => {
    pn.userData.tick(dt, t);
    mos.userData.tick(dt, t);
    cmos.userData.tick(dt);
    const st = mos.userData.mosState;
    const cs = cmos.userData.cmosState;
    g.userData.cmosText = `CMOS:输入 ${cs.input} → 输出 ${cs.input === 1 ? 0 : 1}`;
    void mosVTH; void st;
  };

  g.userData.api = {
    // PN(原接口保留)
    setV(v) { pn.userData.api.setV(v); },
    resumeAuto() { pn.userData.api.resumeAuto(); },
    get V() { return pn.userData.api.V; },
    // MOS
    setVg(v) { mos.userData.mosState.vg = v; mos.userData.mosState.auto = false; mos.userData.mosState.autoT = 0; },
    resumeAutoMos() { mos.userData.mosState.auto = true; },
    // CMOS
    toggleCmos() {
      const cs = cmos.userData.cmosState;
      cs.input = cs.input === 1 ? 0 : 1;
      return cs.input;
    },
  };
  return g;
};
