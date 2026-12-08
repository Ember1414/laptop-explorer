/* ============================================================
 * core/instancedHelper.js — InstancedMesh 批量渲染封装
 * 密集重复小件(贴片元件、内存颗粒、螺丝群)统一走这里,
 * 每个实例带轻微随机扰动(QUALITY_BASELINE 〇.4)。
 * ============================================================ */
window.LX = window.LX || {};
LX.instanced = {};

/**
 * 用给定变换数组构建 InstancedMesh。
 * @param {THREE.BufferGeometry} geo
 * @param {THREE.Material} material
 * @param {Array} transforms [{ p:[x,y,z], r?:[rx,ry,rz], s?:number }, ...]
 */
LX.instanced.build = function (geo, material, transforms) {
  const im = new THREE.InstancedMesh(geo, material, transforms.length);
  const d = new THREE.Object3D();
  transforms.forEach((t, i) => {
    d.position.set(t.p[0], t.p[1], t.p[2]);
    d.rotation.set(t.r ? t.r[0] : 0, t.r ? t.r[1] : 0, t.r ? t.r[2] : 0);
    if (t.s) d.scale.setScalar(t.s);
    d.updateMatrix();
    im.setMatrixAt(i, d.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
  return im;
};

/**
 * 生成一批带扰动的变换(位置网格 + 随机抖动)。
 * @param {object} opts
 *   from:[x,y,z] 起点网格索引原点, step:[dx,dy,dz] 间距, cols/rows/layers 网格规模,
 *   jitterP 位置抖动幅度, jitterR 旋转抖动幅度(弧度), scaleRange:[min,max], seed 随机种子
 */
LX.instanced.jitterGrid = function (opts) {
  const {
    from = [0, 0, 0], step = [0.1, 0, 0],
    cols = 1, rows = 1, layers = 1,
    jitterP = 0.01, jitterR = 0.1, scaleRange = [0.95, 1.05],
    seed = 1,
  } = opts;
  const rnd = LX.textures.random(seed);
  const out = [];
  for (let l = 0; l < layers; l++)
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        out.push({
          p: [
            from[0] + c * step[0] + (rnd() - 0.5) * 2 * jitterP,
            from[1] + r * step[1] + (rnd() - 0.5) * 2 * jitterP,
            from[2] + l * step[2] + (rnd() - 0.5) * 2 * jitterP,
          ],
          r: [(rnd() - 0.5) * 2 * jitterR, (rnd() - 0.5) * 2 * jitterR, (rnd() - 0.5) * 2 * jitterR],
          s: scaleRange[0] + rnd() * (scaleRange[1] - scaleRange[0]),
        });
      }
  return out;
};

/* ============================================================
 * batchStatic — 静态小件自动合批(F6)
 * 把 root 子树里"静态、不透明、小尺寸"的普通 Mesh 按
 * (几何签名, 材质签名, 命名锚点) 分桶重组为 InstancedMesh。
 * 用于主板细节层等纯装饰小件(阻容/过孔/螺丝柱),外观零变化。
 *
 * 材质动画契约:tick 若只突变材质(如 MOSFET 闪烁/QLED 轮替),
 * 模型在 root.userData.animatedMats 声明这些材质对象;签名命中
 * 声明集合的网格不参与合批(保留独立 mesh,闪烁行为与合批前一致)。
 * 变换动画(tick 改 transform)仍靠 tick/teardown 祖先排除。
 *
 * 排除(保持行为不变):
 * - 已实例化 / SkinnedMesh / isHitbox / userData.noBatch(逃生口)
 * - tick 或 teardown 动画祖先(动画区内的网格不动)
 * - 材质签名命中 animatedMats 声明(见上)
 * - 透明、opacity<1、非 Normal 混合、depthWrite=false、renderOrder≠0
 * - 世界尺寸 > maxDim 的结构件(板体/屏蔽罩不值得合)
 *
 * 锚点:实例网格挂在最近的【命名】祖先组内 —— 入口代理就是命名组
 * (sceneManager buildProxies),这样射线归属/悬停入口映射与合批前
 * 完全一致;实例矩阵烘焙到锚点局部系(锚点缩放不重复作用)。
 *
 * 释放:按"剩余使用者"回收源网格独占的几何/材质(含非共享贴图),
 * 与 sceneManager.disposeGroup 同一套判定(userData.shared 跳过)。
 * 统计写入 LX.instanced.lastBatchStats 供验收读取。
 * ============================================================ */
LX.instanced.batchStatic = function (root, opts = {}) {
  const minCount = opts.minCount || 3;
  const maxDim = opts.maxDim || 0.16;
  root.updateWorldMatrix(true, true);

  // 被声明为"tick 会突变"的材质 → 按签名排除
  const exclSigs = new Set();
  for (const m of [...(opts.animatedMats || []), ...(root.userData.animatedMats || [])]) {
    if (m && m.isMaterial) exclSigs.add(matSigOf(m));
  }

  const isAnimatedZone = (o) => {
    for (let a = o; a && a !== root.parent; a = a.parent) {
      const ud = a.userData;
      if (!ud) continue;
      if (ud.teardown) return true;
      // 声明了 animatedMats 的 tick 只突变材质(MOSFET 闪烁类),
      // 不构成变换动画区;未声明的 tick 视为可能改 transform,整区排除
      if (ud.tick && !ud.animatedMats) return true;
    }
    return false;
  };
  function matSigOf(m) {
    return JSON.stringify({
      c: m.color && m.color.getHex(), r: m.roughness, mt: m.metalness,
      e: m.emissive && m.emissive.getHex(), ei: m.emissiveIntensity,
      op: m.opacity, tr: m.transparent, side: m.side, flat: m.flatShading,
      ew: m.envMapIntensity, map: m.map && m.map.uuid, rm: m.roughnessMap && m.roughnessMap.uuid,
      mm: m.metalnessMap && m.metalnessMap.uuid, nm: m.normalMap && m.normalMap.uuid,
      ao: m.aoMap && m.aoMap.uuid, dw: m.depthWrite,
    });
  }
  const geoSig = (geo) => geo.type + '|' + JSON.stringify(geo.parameters || {});
  // 命名锚点:mesh → 最近的命名祖先(或 root 本身)
  const anchorOf = (o) => {
    for (let a = o.parent; a; a = a.parent) {
      if (a === root || a.name) return a;
    }
    return root;
  };

  const cands = [];
  const _sz = new THREE.Vector3(), _ws = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (o.userData && (o.userData.isHitbox || o.userData.noBatch)) return;
    if (o.renderOrder !== 0) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.opacity < 1 || m.wireframe || m.depthWrite === false ||
        (m.blending !== undefined && m.blending !== THREE.NormalBlending)) return;
    if (isAnimatedZone(o)) return;
    const sig = matSigOf(m);
    if (exclSigs.has(sig)) return; // 材质被 tick 突变:保留独立 mesh,闪烁行为不变
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const size = o.geometry.boundingBox.getSize(_sz);
    o.getWorldScale(_ws);
    if (Math.max(size.x * _ws.x, size.y * _ws.y, size.z * _ws.z) > maxDim) return;
    cands.push({ mesh: o, geo: geoSig(o.geometry), mat: sig, anchor: anchorOf(o) });
  });

  const buckets = new Map();
  for (const c of cands) {
    const k = c.geo + '::' + c.mat + '::' + c.anchor.uuid;
    let b = buckets.get(k);
    if (!b) { b = []; buckets.set(k, b); }
    b.push(c);
  }

  const _aw = new THREE.Matrix4(), _rel = new THREE.Matrix4();
  const batchedCands = [];
  for (const b of buckets.values()) {
    if (b.length < minCount) continue; // 小桶保留原样:绝不能进入下面的移除流程
    const first = b[0];
    const im = new THREE.InstancedMesh(first.mesh.geometry, first.mesh.material, b.length);
    im.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    _aw.copy(first.anchor.matrixWorld).invert();
    b.forEach((c, i) => {
      _rel.multiplyMatrices(_aw, c.mesh.matrixWorld); // 锚点局部系
      im.setMatrixAt(i, _rel);
    });
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false; // r147 实例包围球按原始几何算,不关会整体消失
    im.castShadow = b.some((c) => c.mesh.castShadow);
    im.receiveShadow = b.some((c) => c.mesh.receiveShadow);
    first.anchor.add(im);
    batchedCands.push(...b);
  }

  // 移除【仅被合批】的源网格;几何/材质按"剩余使用者"回收(新实例网格也是
  // 使用者)。小桶候选不入此列 —— 首版曾把全部候选无差别移除,62 个小件
  // (独立 canvas 贴图的刻字平面等)被静默删掉,近景直接缺字缺件。
  const geoUsers = new Map(), matUsers = new Map();
  const count = (o) => {
    if (!o.isMesh) return;
    geoUsers.set(o.geometry, (geoUsers.get(o.geometry) || 0) + 1);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => { if (m) matUsers.set(m, (matUsers.get(m) || 0) + 1); });
  };
  for (const c of batchedCands) {
    if (c.mesh.parent) c.mesh.parent.remove(c.mesh);
  }
  root.traverse(count);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (!m || matUsers.get(m)) return;
      for (const k in m) {
        const v = m[k];
        if (v && v.isTexture && !(v.userData && v.userData.shared)) v.dispose();
      }
      m.dispose();
    });
    if (!geoUsers.get(o.geometry)) o.geometry.dispose();
  });

  LX.instanced.lastBatchStats = { candidates: cands.length, removed: batchedCands.length,
    keptSmall: cands.length - batchedCands.length, buckets: new Set(batchedCands.map((c) => c.geo + c.mat + c.anchor.uuid)).size,
    batched: batchedCands.length };
  return root;
};
