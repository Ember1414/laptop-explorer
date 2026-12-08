/* ============================================================
 * models/cooling/cooling.js — 散热模组(参考 X1 Carbon Gen 11)
 * 真机构成:两只小离心风扇分列后缘左右 + 一根粗压扁热管横贯 +
 * 两侧鳍片堆 + 冷头压在 CPU 上。
 * 几何:叶片为参数化曲面(后掠 + 外倾),热管为圆角矩形截面沿
 * CatmullRom 路径扫掠(压扁截面,非圆管);坐标直接使用整机坐标
 * (风扇中心 x ±1.02 / z -0.88),装配层只放 y。
 * 教学层:热管内部工质相变粒子沿真实管路循环;负载→转速惯性。
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.cooling = {};

/* ---------- 参数化弯曲叶片几何(离心叶轮单片) ----------
 * r0→r1 沿径向,后掠角随半径二次增长,叶片沿轴向微倾(离心受力面)。
 * 曲率精修:径向 16 段平滑后掠 + 弦向拱度(平板条带弯成翼型)+
 * 叶尖收薄 + 内外端面封口(近景不见开口空腔)。 */
function blowerBladeGeometry(r0, r1, sweep, axialW, seg = 16, thick = 0.004, camber = 0.012) {
  const pos = [], idx = [];
  const rows = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const r = r0 + t * (r1 - r0);
    const th = sweep * t * t;                                       // 后掠(二次)
    const yTip = axialW * 0.5 * (0.35 + 0.65 * Math.pow(t, 1.25));  // 顶缘外倾(弧线)
    const off = thick * 0.5 * (1 - 0.45 * t);                       // 叶尖收薄至 55%
    // 弦向拱度:中段沿后掠方向外凸 sin(πt),两端精确回到弦线(端面共面)
    const cam = camber * Math.sin(Math.PI * t);
    const th2 = th + cam / r;
    const x = Math.sin(th2) * r, z = Math.cos(th2) * r;
    // 切向单位向量(后掠方向):给叶片正反两面各偏移 off
    const tx = Math.cos(th2), tz = -Math.sin(th2);
    rows.push(pos.length / 3);
    pos.push(x - tx * off, -yTip, z - tz * off,   // A 面
             x + tx * off, -yTip, z + tz * off,   // B 面
             x - tx * off, yTip, z - tz * off,    // C 面
             x + tx * off, yTip, z + tz * off);   // D 面
  }
  for (let i = 0; i < seg; i++) {
    const a = rows[i], b = rows[i + 1];
    // A-B 底条 / C-D 顶条 / A-C 压力面 / B-D 吸力面
    idx.push(a, a + 1, b, a + 1, b + 1, b);
    idx.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);
    idx.push(a, b, a + 2, a + 2, b, b + 2);
    idx.push(a + 1, a + 3, b + 1, a + 3, b + 3, b + 1);
  }
  // 端面封口:独立顶点(避免与侧面法线平均出软边);拱度在两端为 0,四点精确共面
  const a0 = rows[0], a1 = rows[seg];
  const base = pos.length / 3;
  pos.push(...pos.slice(a0 * 3, a0 * 3 + 12), ...pos.slice(a1 * 3, a1 * 3 + 12));
  idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);       // 内端:法线朝轴心
  idx.push(base + 4, base + 5, base + 6, base + 5, base + 7, base + 6);   // 外端:法线朝外
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

LX.models.cooling.build = function () {
  const P = LX.profile;
  const M = LX.materials;
  const g = new THREE.Group();

  const FAN_Y = 0.045;            // 风扇壳底(内腔底 0.039 上方)
  const hubR = 0.07, impR0 = 0.085, impR1 = 0.235;
  const housingMat = M.mat(0x2b313a, { metalness: 0.35, roughness: 0.5, roughnessMap: LX.textures.grain() });
  const bladeMat = M.mat(0x4a525e, { metalness: 0.6, roughness: 0.35 });

  const spinGroups = [], blurDiscs = [];
  const N_BLADE = 26;

  for (const sx of [-1, 1]) {
    const cx = sx * 1.02, cz = -0.84;

    // 蜗壳:环形外壁(薄壳圆筒)+ 后向出风管(对接后墙格栅)
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.055, 40, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x272c34, metalness: 0.35, roughness: 0.5, roughnessMap: LX.textures.grain(),
        side: THREE.DoubleSide,
      }));
    wall.position.set(cx, FAN_Y + 0.0275, cz);
    const duct = LX.geo.rbox(0.26, 0.055, 0.18, housingMat, 0.008, 1);
    duct.position.set(cx, FAN_Y + 0.0275, cz - 0.14); // 风道连到后墙排风格栅(z -1.07..-0.89)
    // 底板(蜗壳底面)
    const floorPlate = LX.geo.cyl(0.25, 0.004, housingMat, 40);
    floorPlate.position.set(cx, FAN_Y + 0.002, cz);

    // 叶轮:轮毂 + 26 片弯曲叶片(单 BufferGeometry)+ 顶环
    const impeller = new THREE.Group();
    impeller.name = sx < 0 ? 'fan-rotor-l' : 'fan-rotor-r'; // R4:转子子件入口
    impeller.position.set(cx, FAN_Y + 0.03, cz);
    const bladeGeoParts = [];
    const single = blowerBladeGeometry(impR0, impR1, 0.85, 0.005);
    const bladeT = [];
    for (let i = 0; i < N_BLADE; i++) {
      const a = (i / N_BLADE) * Math.PI * 2;
      bladeT.push({ p: [0, 0, 0], r: [0, -a, 0] });
    }
    impeller.add(LX.instanced.build(single, bladeMat, bladeT));
    const hub = LX.geo.cyl(hubR, 0.028, M.chip(), 20);
    hub.position.y = 0.001;
    impeller.add(hub);
    // 轮毂中心轴标
    const hubCap = LX.geo.cyl(0.02, 0.004, M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 }), 14);
    hubCap.position.y = 0.016;
    impeller.add(hubCap);
    const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.008, 8, 44), bladeMat);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.y = 0.001;
    impeller.add(shroud);

    // 顶部进风格栅(径向栅条,真实挡圈)
    const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.013, 8, 40),
      M.mat(0x14171c, { roughness: 0.7 }));
    intakeRing.rotation.x = Math.PI / 2;
    intakeRing.position.set(cx, FAN_Y + 0.058, cz);
    const slotT = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      slotT.push({ p: [cx + Math.cos(a) * 0.145, FAN_Y + 0.058, cz + Math.sin(a) * 0.145], r: [0, -a, 0] });
    }

    // 运动模糊盘(转速高时淡入)
    const blurCv = document.createElement('canvas');
    blurCv.width = 128; blurCv.height = 128;
    const bg2 = blurCv.getContext('2d');
    bg2.translate(64, 64);
    for (let i = 0; i < 60; i++) {
      const a0 = Math.random() * Math.PI * 2, r0 = 8 + Math.random() * 52;
      bg2.strokeStyle = `rgba(190,205,225,${0.10 + Math.random() * 0.16})`;
      bg2.lineWidth = 1 + Math.random() * 2;
      bg2.beginPath(); bg2.arc(0, 0, r0, a0, a0 + 0.5 + Math.random() * 1.2); bg2.stroke();
    }
    const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.235, 30),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blurCv), transparent: true, opacity: 0, depthWrite: false }));
    blurDisc.rotation.x = -Math.PI / 2;
    blurDisc.position.set(cx, FAN_Y + 0.062, cz);
    blurDiscs.push(blurDisc);
    spinGroups.push(impeller);

    // 风扇固定螺丝 ×3(壳耳)
    const fsT = [];
    for (const a of [0.5, 2.6, 4.7]) {
      fsT.push({ p: [cx + Math.cos(a) * 0.24, FAN_Y + 0.056, cz + Math.sin(a) * 0.24], r: [0, 0, 0] });
    }
    g.add(wall, duct, floorPlate, impeller, intakeRing,
      LX.instanced.build(new THREE.BoxGeometry(0.04, 0.004, 0.011), M.mat(0x14171c, { roughness: 0.7 }), slotT),
      LX.instanced.build(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 10),
        M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 }), fsT),
      blurDisc);

    // 减震胶垫
    for (const a of [1.05, 4.2]) {
      const grommet = LX.geo.cyl(0.016, 0.018, M.rubber(), 10);
      grommet.position.set(cx + Math.cos(a) * 0.25, FAN_Y - 0.008, cz + Math.sin(a) * 0.25);
      g.add(grommet);
    }
  }

  /* ----- 鳍片堆 ×2(后缘,风道对接后墙格栅) ----- */
  const finMat = M.mat(0xc07830, { metalness: 0.92, roughness: 0.34, envMapIntensity: 1.0 }); // 镀镍鳍片偏暗铜
  const finBaseMat = M.mat(0x30353d, { metalness: 0.6, roughness: 0.4 });
  const finT = [];
  const N_FIN = 28;
  for (const sx of [-1, 1]) {
    for (let i = 0; i < N_FIN; i++) {
      finT.push({ p: [sx * (0.42 + i * 0.0093), 0.068, -0.88], r: [0, 0, 0] });
    }
  }
  const finStack = LX.instanced.build(new THREE.BoxGeometry(0.0045, 0.055, 0.30), finMat, finT);
  finStack.name = 'fin-stack'; // R4:鳍片组子件入口
  g.add(finStack);
  for (const sx of [-1, 1]) {
    const finBase = LX.geo.rbox(0.26, 0.008, 0.31, finBaseMat, 0.003, 1);
    finBase.position.set(sx * 0.54, 0.044, -0.88);
    const finCover = LX.geo.rbox(0.27, 0.005, 0.32, finBaseMat, 0.002, 1);
    finCover.position.set(sx * 0.54, 0.0935, -0.88);
    g.add(finBase, finCover);
  }

  /* ----- 单根粗压扁热管:圆角矩形截面沿路径扫掠 -----
   * 截面 8mm 宽 × 2.5mm 厚(参考机型"一根粗热管");
   * 路径:左鳍片 → 左风扇内缘 → CPU 冷头 → 右风扇内缘 → 右鳍片。 */
  const PY = 0.088;
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.60, PY, -0.84),
    new THREE.Vector3(-0.32, PY, -0.74),
    new THREE.Vector3(0.00, PY, -0.66),   // CPU 冷头上方
    new THREE.Vector3(0.32, PY, -0.74),
    new THREE.Vector3(0.60, PY, -0.84),
  ], false, 'catmullrom', 0.35);
  const pipeShape = (() => {
    const w = 0.08, t = 0.025, r = 0.007;
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -t / 2);
    s.lineTo(w / 2 - r, -t / 2);
    s.quadraticCurveTo(w / 2, -t / 2, w / 2, -t / 2 + r);
    s.lineTo(w / 2, t / 2 - r);
    s.quadraticCurveTo(w / 2, t / 2, w / 2 - r, t / 2);
    s.lineTo(-w / 2 + r, t / 2);
    s.quadraticCurveTo(-w / 2, t / 2, -w / 2, t / 2 - r);
    s.lineTo(-w / 2, -t / 2 + r);
    s.quadraticCurveTo(-w / 2, -t / 2, -w / 2 + r, -t / 2);
    s.closePath();
    return s;
  })();
  const pipeGeo = new THREE.ExtrudeGeometry(pipeShape, {
    steps: 72, extrudePath: pipeCurve, bevelEnabled: false, curveSegments: 6,
  });
  const pipeMesh = new THREE.Mesh(pipeGeo, M.copper());
  pipeMesh.name = 'heatpipe'; // R4:热管子件入口
  g.add(pipeMesh);

  // 压扁环扣(沿弧长,环轴对齐切线)
  const crimps = [];
  for (const uu of [0.14, 0.36, 0.64, 0.86]) {
    const p = pipeCurve.getPointAt(uu);
    const tan = pipeCurve.getTangentAt(uu);
    const c = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.005, 8, 18), M.copper());
    c.position.copy(p);
    c.lookAt(p.clone().add(tan));
    c.scale.set(1, 0.28, 1);
    crimps.push(c);
  }
  g.add(...crimps);

  /* ----- CPU 冷头:铜板 + 导热垫 + 四角螺丝 ----- */
  const coldPlate = LX.geo.rbox(0.30, 0.012, 0.26, M.copper(), 0.006, 1);
  coldPlate.position.set(0, PY - 0.012, -0.66);
  const pad = LX.geo.rbox(0.31, 0.0025, 0.27, M.mat(0x5a6b7a, { roughness: 0.85, metalness: 0.05 }), 0.0008, 1);
  pad.position.set(0, PY - 0.0085, -0.66);
  const screwT = [];
  for (const [sx2, sz2] of [[-0.12, -0.10], [0.12, -0.10], [-0.12, 0.10], [0.12, 0.10]]) {
    screwT.push({ p: [sx2, PY + 0.008, -0.66 + sz2], r: [0, 0, 0] });
  }
  g.add(coldPlate, pad,
    LX.instanced.build(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 10),
      M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 }), screwT));

  /* ----- 热管内部工质相变(教学层):蒸发端(CPU)→ 两端冷凝 ----- */
  const pipePoint = (t, out) => {
    // 0..1 沿"左鳍片→右鳍片";工质从中央(CPU)向两端流动
    const tt = 0.5 + (t - 0.5) * 0.98;
    return pipeCurve.getPointAt(Math.min(Math.max(tt, 0), 1), out);
  };
  const NV = 8, NL = 8;
  const vapor = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff5030, emissiveIntensity: 1.6, roughness: 0.3 }), NV);
  const liquid = new THREE.InstancedMesh(new THREE.SphereGeometry(0.016, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x2a6bff, emissiveIntensity: 1.4, roughness: 0.3 }), NL);
  g.add(vapor, liquid);
  const vapState = [], liqState = [];
  const rr2 = LX.textures.random(9);
  for (let i = 0; i < NV; i++) {
    const dir = i % 2 === 0 ? 1 : -1; // 一半向左一半向右
    vapState.push({ t: 0.5 + dir * (i / NV) * 0.5, sp: (0.10 + rr2() * 0.05) * dir });
  }
  for (let i = 0; i < NL; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    liqState.push({ t: 0.5 + dir * ((i + 0.5) / NL) * 0.5, sp: -(0.05 + rr2() * 0.03) * dir });
  }
  const tmpV = new THREE.Vector3(), tmpC = new THREE.Color();
  const d = new THREE.Object3D();
  const C_LIQ = new THREE.Color(0x2a6bff), C_VAP = new THREE.Color(0xff5030);

  /* ----- 负载 → 双风扇转速惯性 -----
   * M1:负载与角速度迁入 LX.deviceState(固定步长模拟),节点切换
   * 销毁/重建模型后风扇转速不重置;本 tick 只做表现(读状态)。 */
  const DS = LX.deviceState;
  const OMEGA_MAX = 34;
  const RPM = () => DS.fanRpm();

  g.userData.tick = (dt, t) => {
    const load = DS.state.cpuLoad;
    const omega = DS.state.fanOmega;
    for (const sg of spinGroups) sg.rotation.y += omega * dt;
    const blurK = Math.min(Math.max((omega - 8) / (OMEGA_MAX - 8), 0), 1) * 0.55;
    for (const bd of blurDiscs) {
      bd.material.opacity = blurK;
      bd.rotation.z -= omega * dt * 0.6;
    }

    // 工质:汽相由 CPU 蒸发端向两端冷凝端(快),液相回流(慢)
    const flow = 0.55 + load * 0.75;
    for (let i = 0; i < NV; i++) {
      const v = vapState[i];
      v.t += v.sp * flow * dt;
      if (v.t > 1) v.t = 0.5; if (v.t < 0) v.t = 0.5;
      const dist = Math.abs(v.t - 0.5);
      pipePoint(v.t, tmpV);
      tmpC.lerpColors(C_VAP, C_LIQ, Math.min(Math.max((dist - 0.15) / 0.3, 0), 1));
      vapor.setColorAt(i, tmpC);
      d.position.copy(tmpV).y += 0.008;
      d.scale.setScalar(0.8 + Math.sin(t * 8 + i * 2) * 0.2);
      d.updateMatrix();
      vapor.setMatrixAt(i, d.matrix);
    }
    for (let i = 0; i < NL; i++) {
      const v = liqState[i];
      v.t += v.sp * (0.4 + load * 0.5) * dt;
      if (v.t > 1) v.t = 0.5; if (v.t < 0) v.t = 0.5;
      pipePoint(v.t, tmpV).y -= 0.006;
      tmpC.copy(C_LIQ);
      liquid.setColorAt(i, tmpC);
      d.position.copy(tmpV);
      d.scale.setScalar(1);
      d.updateMatrix();
      liquid.setMatrixAt(i, d.matrix);
    }
    vapor.instanceColor.needsUpdate = true;
    liquid.instanceColor.needsUpdate = true;
    vapor.instanceMatrix.needsUpdate = true;
    liquid.instanceMatrix.needsUpdate = true;

    const el = document.getElementById('cooling-status');
    if (el) {
      const phase = load > 0.55 ? '高负载:蒸发端大量吸热(液→气),双风扇加速' : '低负载:少量工质循环,风扇低速静音';
      el.textContent = `负载 ${Math.round(load * 100)}% · 双风扇 ${RPM()} RPM · ${phase}`;
    }
  };

  g.userData.api = {
    setLoad(v) { DS.set('cpuLoad', Math.min(Math.max(v, 0), 1)); },
    get load() { return DS.state.cpuLoad; },
  };
  return g;
};
