/* ============================================================
 * sceneManager.js — 场景管理器(组合根/入口)
 * 职责:渲染器与场景装配、节点栈导航、纪录片式相机运镜、
 *       模型懒加载与 dispose、悬停高亮、点击进入子节点、
 *       键盘按压反馈、主循环。
 *
 * 部件入口规则:当前模型里 name === child.id 的 Object3D 即入口
 * (hover 高亮 + 点击进入);找不到时回退为发光球占位。
 * 视觉标准见 QUALITY_BASELINE.md。
 * ============================================================ */
(function () {
  'use strict';

  /* ---------- 渲染器:PBR + PCFSoft 阴影 + ACES 色调映射 ---------- */
  const container = document.getElementById('app');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // A 显示管线:曝光与后处理参数统一走 core/renderConfig.js(0.8 → 1.05)
  renderer.toneMappingExposure = LX.render.exposure;
  // 后处理一帧内会 render 多次,自动重置会让统计只剩最后一趟 → 手动按帧重置
  renderer.info.autoReset = false;
  container.appendChild(renderer.domElement);
  LX.renderer = renderer; // core/lighting 需要

  /* A 显示管线:深灰径向渐变背景(纯黑没有反射参照)+ 抖动消除 8bit 色带 */
  function makeBackdropTexture() {
    const S = 1024;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const inner = LX.render.bg.inner;
    const outer = LX.render.bg.outer;
    const ch = (hex, s) => (hex >> s) & 255;
    // 多节点 + smoothstep:sRGB 暗部 1/255 的台阶会被 gamma 放大成同心环,
    // 单纯两段渐变一定会出环,必须把过渡写成连续曲线
    const grad = g.createRadialGradient(S * 0.5, S * 0.42, 0, S * 0.5, S * 0.42, S * 0.78);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const k = t * t * (3 - 2 * t);
      const mix = (s) => Math.round(ch(inner, s) + (ch(outer, s) - ch(inner, s)) * k);
      grad.addColorStop(t, `rgb(${mix(16)},${mix(8)},${mix(0)})`);
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    // 不做任何噪声抖动:8bit 色带在深色场景里不可见,
    // 而任何逐像素噪声被拉伸到全屏后都会变成"灰尘"斑点(用户验收否决)
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  const scene = new THREE.Scene();
  LX.scene = scene; // 暴露:光向回归/检查脚本使用
  // 后处理含 GammaCorrection 线性→sRGB:背景贴图取 sRGB,雾色单独转线性
  scene.background = makeBackdropTexture();
  scene.fog = new THREE.Fog(new THREE.Color(LX.render.bg.outer).convertSRGBToLinear(), 30, 80);

  // D 摄影:fov 50 → 35。50 度的广角会把机身边缘向外拉,是“网页里的 3D”最大的廉价感来源;
  // 35 度接近产品摄影的常用焦段。代价是视锥变窄,必须把相机距离同比例拉远。
  const camera = new THREE.PerspectiveCamera(LX.render.fov, window.innerWidth / window.innerHeight, 0.01, 200);
  // 旧的 cameraDistance 全部是按 fov 50 手工调的:用 FOV_COMP 换算,
  // 40 个节点的取景一个都不用改(最小侵入)
  const FOV_COMP = Math.tan(THREE.MathUtils.degToRad(50 / 2)) / Math.tan(THREE.MathUtils.degToRad(LX.render.fov / 2));
  camera.position.set(7.4, 6.4, 10.2);

  /* ---------- 舞台:光照/环境/地面 与 后处理管线 与 交互控制 ---------- */
  LX.lighting.setup(scene);
  const post = LX.post.create(renderer, scene, camera);
  const controls = LX.createControls(camera, renderer.domElement);
  // R2:用户一旦手动交互(旋转/滚轮),自动取景不再打扰本次构建
  let userTouched = false;
  controls.addEventListener('start', () => { userTouched = true; });

  // Q1:画质/尺寸唯一服务装配(自动模式起步;URL ?q= 稍后由 restoreFromURL 覆盖为手动)
  LX.quality.init({
    renderer, post, camera,
    mobile: isSmallDevice(),
    onLabel: (txt, tip) => {
      const b = document.getElementById('quality-btn');
      if (b) { b.textContent = txt; b.title = tip || ''; }
    },
  });
  function isSmallDevice() {
    return (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 720;
  }

  // D 摄影:首屏与节点取景用同一套公式(旧实现首屏是写死机位,
  // 从内部返回后会突然变近 27%,构图不连续)
  {
    const startDir = new THREE.Vector3(7.4, 6.4, 10.2).normalize();
    camera.position.copy(framingFor(SCENE_TREE, startDir).pos);
    controls.target.set(0, 0, 0);
  }

  /* ---------- 极简补间引擎(按墙钟时间推进,掉帧不拖长过渡) ---------- */
  const tweens = [];
  function addTween({ duration, ease = LX.Ease.inOutCubic, onUpdate, onComplete }) {
    const tw = { t: 0, duration, ease, onUpdate, onComplete, dead: false };
    tweens.push(tw);
    return tw;
  }
  function updateTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      if (tw.dead) { tweens.splice(i, 1); continue; }
      tw.t += dt;
      const k = Math.min(tw.t / tw.duration, 1);
      tw.onUpdate && tw.onUpdate(tw.ease(k), k);
      if (k >= 1) {
        tweens.splice(i, 1);
        tw.onComplete && tw.onComplete();
      }
    }
  }

  /**
   * 相机飞行:position 走二次贝塞尔(可选弧线抬升),target 线性补间。
   * arcLift > 0 时镜头先抬起再落下,模拟纪录片运镜(基线 10)。
   */
  function flyCamera(toPos, toTarget, duration, ease, onComplete, arcLift = 0) {
    const p0 = camera.position.clone();
    const t0 = controls.target.clone();
    const mid = p0.clone().add(toPos).multiplyScalar(0.5);
    mid.y += arcLift;
    addTween({
      duration, ease, onComplete,
      onUpdate: (e) => {
        const a = (1 - e) * (1 - e), b = 2 * e * (1 - e), c = e * e;
        camera.position.set(
          a * p0.x + b * mid.x + c * toPos.x,
          a * p0.y + b * mid.y + c * toPos.y,
          a * p0.z + b * mid.z + c * toPos.z);
        controls.target.lerpVectors(t0, toTarget, e);
      },
    });
  }

  /* ---------- 场景管理器状态 ---------- */
  const ACCENT = 0x4cc2ff;
  const HOVER = 0xffe066;

  const mgr = {
    stack: [SCENE_TREE],
    currentGroup: null,
    proxies: [],
    hovered: null,
    outline: null,
    lastHovered: null,
    isolated: null,
    focused: null,
    transitioning: false,
    modelTime: 0,           // 当前模型构建后的累计秒数(驱动 tick 入场动画)
    pointer: new THREE.Vector2(-10, -10),
    raycaster: new THREE.Raycaster(),
    downPos: null,
    labelReg: null,
    downOnKey: false,       // 按下的是键帽时,松开不触发"进入子节点"
    clock: new THREE.Clock(),
  };

  let bootReframedFor = null; // R2:已完成"开盖后安全区重取景"的构建实例
  let urlHadCamera = false;   // R2:URL 携带相机参数时不做开盖重取景
  let ctrlLockTime = 0; // OrbitControls 连续禁用计时(旋转看门狗)

  /* ----- 过渡收尾 + "过渡中收到的导航请求" -----
   * 旧实现:过渡期间收到的进入/返回请求被直接丢弃(`if (transitioning) return`),
   * 用户连点两下、或用真实指针快速走查部件时表现为"点了没反应"。
   * 现在改为排队:过渡结束后补一次 teleport 导航(不叠加运镜,避免二次长动画)。 */
  let pendingNav = null;
  function queueNav(id) { if (id) pendingNav = { id }; }
  function endTransition() {
    mgr.transitioning = false;
    controls.enabled = true;
    ctrlLockTime = 0;
    const q = pendingNav;
    pendingNav = null;
    if (q) setTimeout(() => { if (!mgr.transitioning) LX.navigateTo(q.id); }, 0);
  }

  /* ----- F3:爆炸视图状态(k=0 合拢,k=1 完全展开;临界阻尼弹簧) ----- */
  let explodeK = 0, explodeV = 0, explodeTarget = 0;
  let _explodeSlider = null;
  function explodeSliderEl() {
    if (!_explodeSlider) _explodeSlider = document.getElementById('explode-slider');
    return _explodeSlider;
  }

  function updateExplode(dt) {
    if (explodeK === explodeTarget && explodeV === 0) return;
    explodeV += ((explodeTarget - explodeK) * 120 - explodeV * 22) * dt;
    explodeK += explodeV * dt;
    if (Math.abs(explodeTarget - explodeK) < 1e-3 && Math.abs(explodeV) < 1e-3) {
      explodeK = explodeTarget;
      explodeV = 0;
    }
    const g = mgr.currentGroup;
    if (g && g.userData.setExplode) g.userData.setExplode(explodeK);
    const es = explodeSliderEl();
    if (es && document.activeElement !== es) es.value = String(Math.round(explodeK * 100));
  }

  /** F3:语义状态(可观测,供 UI / URL / 测试使用) */
  function currentState() {
    if (mgr.transitioning) return 'transitioning';
    if (explodeTarget > 0.5) return 'exploded';
    if (mgr.focused) return 'focusPart';
    const id = mgr.stack[mgr.stack.length - 1].id;
    if (id === 'laptop') return 'overview';
    if (id === 'interior') return 'internals';
    return 'part';
  }
  LX.getState = currentState;

  /* ----- 模型构建与释放(懒加载,需求 4) ----- */
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function buildNode(node) {
    try {
      const group = node.model();
      userTouched = false; // 新构建 = 重新给自动取景机会(用户交互后不覆盖)
      group.traverse((o) => {
        if (o.isMesh) {
          // 屏幕总成等大平面不参与投影(否则会在 C 壳上压出一条阴影带)
          o.castShadow = !o.userData.noCastShadow;
          o.receiveShadow = true;
          /* R3 修复"转视角时模型整块消失":r147 的 InstancedMesh 用**原始几何**
           * 算包围球,实例铺开几十厘米后球还在原点附近 —— 相机一转,原点出画,
           * 整批实例(键帽/阻容/螺丝/字符片)就一起被视锥剔除掉。
           * 统一关掉实例网格的视锥剔除;单网格仍按几何包围球剔除,开销可控。 */
          if (o.isInstancedMesh) o.frustumCulled = false;
          // C:环境反射强度由材质预设决定(金属 1.0~1.2 / 内衬 0.25),
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            // 纹理全开各向异性过滤:只在值变化时重传,
            // 否则共享贴图(拉丝/PCB/AG)每进一次节点就重传一遍
            for (const k in m) {
              const v = m[k];
              if (v && v.isTexture && v.anisotropy !== maxAniso) {
                v.anisotropy = maxAniso;
                v.needsUpdate = true;
              }
            }
          });
        }
      });
      scene.add(group);
      mgr.modelTime = 0;
      /* R3:主光阴影相机按当前节点尺度收紧(键帽/单键/主板微距都要能投出接触阴影)。
       * 包围盒要等矩阵更新;用 updateMatrixWorld 后再量。 */
      try {
        group.updateMatrixWorld(true);
        if (LX.lighting.fitShadow) LX.lighting.fitShadow(meshBounds(group));
      } catch (e) { /* 光照适配失败不阻塞构建 */ }
      return group;
    } catch (e) {
      // 构建失败绝不冻结交互:记录错误(控制台 window.__errs 可查)并返回空组
      window.__errs = window.__errs || [];
      if (window.__errs.length < 20) window.__errs.push('BUILD:' + ((e && e.stack) || e).toString().slice(0, 300));
      const fallback = new THREE.Group();
      scene.add(fallback);
      mgr.modelTime = 0;
      return fallback;
    }
  }

  function disposeGroup(group) {
    group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose(); // 释放实例矩阵缓冲
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          for (const k in m) {
            const v = m[k];
            // 共享单例贴图(拉丝/颗粒/PCB/AG/污渍)由 LX.textures 持有,
            // 随节点释放会导致下次进入重新上传;标记 shared 的一律跳过
            if (v && v.isTexture && !(v.userData && v.userData.shared)) v.dispose();
          }
          m.dispose();
        });
      }
    });
    scene.remove(group);
  }

  /* ----- 键盘按压反馈(契约:group.userData.keys) -----
   * keys 数组元素两种形态:
   * - InstancedMesh(合批键帽):命中带 instanceId,位姿存 userData.keyInstances
   * - 普通 Mesh(电源键):userData.keyId/baseY 在网格上 */
  const _keyM4 = new THREE.Matrix4();
  const _keyDelta = new THREE.Matrix4();
  /** 字符片随键帽同步下沉(用户反馈:按下后字还留在上方) */
  function syncLegend(ud, delta) {
    if (!ud || ud.legendIndex === undefined || !ud.legendMesh) return;
    _keyM4.copy(ud.legendBaseMatrix).premultiply(_keyDelta.makeTranslation(0, delta, 0));
    ud.legendMesh.setMatrixAt(ud.legendIndex, _keyM4);
    ud.legendMesh.instanceMatrix.needsUpdate = true;
  }
  /* 按压时的逐实例明暗:1.5mm 位移在整机视图只有 0.3px,肉眼看不见。
   * 用 instanceColor 压暗被按的键(其余键保持 1),配合位移才读得出"按下去了"。 */
  const _keyCol = new THREE.Color();
  function setKeyTint(im, i, k) {
    if (!im || !im.instanceColor) return;
    _keyCol.setRGB(k, k, k);
    im.setColorAt(i, _keyCol);
    im.instanceColor.needsUpdate = true;
  }
  function setKeyInstanceY(im, i, data, y) {
    _keyM4.makeTranslation(data.x, y, data.z);
    im.setMatrixAt(i, _keyM4);
    im.instanceMatrix.needsUpdate = true;
    if (data.extras) for (const ex of data.extras) ex.mesh.position.y = ex.y0 + (y - data.baseY);
    syncLegend(data, y - data.baseY);
  }
  function pressKey(obj, instanceId) {
    if (obj && obj.isInstancedMesh) {
      const data = obj.userData.keyInstances && obj.userData.keyInstances[instanceId];
      if (!data || data.pressing || !Number.isFinite(data.baseY)) return;
      data.pressing = true;
      if (data.keyId && LX.onKeyPress) LX.onKeyPress(data.keyId);
      /* R3:按压节奏按真实键程调 —— 下压 55ms(inCubic,像被手指压到底),
       * 释放 240ms 走 outBack(帽体越过静止位再回落,做出穹顶回弹的手感)。
       * 压暗到 0.45:0.58 在暗色机身上仍偏弱,用户反馈"看不出按下去"。 */
      addTween({
        duration: 0.055, ease: LX.Ease.inCubic,
        onUpdate: (e) => {
          setKeyInstanceY(obj, instanceId, data, data.baseY - 0.015 * e); // 1.5mm 键程
          setKeyTint(obj, instanceId, 1 - 0.55 * e);
        },
        onComplete: () => addTween({
          duration: 0.24, ease: LX.Ease.outBack,
          onUpdate: (e) => {
            setKeyInstanceY(obj, instanceId, data, data.baseY - 0.015 * (1 - e));
            setKeyTint(obj, instanceId, 0.45 + 0.55 * Math.min(e, 1));
          },
          onComplete: () => { data.pressing = false; setKeyTint(obj, instanceId, 1); },
        }),
      });
      return;
    }
    // 修复:射线会先命中“字符片”(键帽的子网格),旧代码直接把它当键帽 →
    // baseY 为 undefined → position.y 写成 NaN → 那颗键的字母永久消失
    let keyMesh = obj;
    while (keyMesh && keyMesh.userData.keyId === undefined) keyMesh = keyMesh.parent;
    if (!keyMesh || !Number.isFinite(keyMesh.userData.baseY)) return;
    if (keyMesh.userData.pressing) return;
    keyMesh.userData.pressing = true;
    if (keyMesh.userData.keyId && LX.onKeyPress) LX.onKeyPress(keyMesh.userData.keyId);
    const y0 = keyMesh.userData.baseY;
    addTween({
      duration: 0.09, ease: LX.Ease.inCubic,
      onUpdate: (e) => { keyMesh.position.y = y0 - 0.015 * e; syncLegend(keyMesh.userData, -0.015 * e); }, // 1.5mm 键程(参考机型)
      onComplete: () => addTween({
        duration: 0.16, ease: LX.Ease.outCubic,
        onUpdate: (e) => { keyMesh.position.y = y0 - 0.015 * (1 - e); syncLegend(keyMesh.userData, -0.015 * (1 - e)); },
        onComplete: () => { keyMesh.userData.pressing = false; },
      }),
    });
  }

  /* ----- 入口(子节点点击目标) ----- */
  // 入口精确包围盒:仅统计真实网格(排除 Sprite 标签等视差元素),
  // 保证悬停区域与可见几何一致 —— "指哪判哪"
  function preciseMeshBox(obj) {
    // F6 修复:建盒前刷新世界矩阵(命中盒在入场缩放动画中途创建,
    // 陈旧矩阵会把未缩放的原始几何尺寸永久烘焙进命中盒),
    // 并排除 isHitbox 自身(防止重复构建时反馈膨胀)。
    obj.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    let has = false;
    const _im4 = new THREE.Matrix4();
    const _ib = new THREE.Box3();
    obj.traverse((o) => {
      if (!o.isMesh || (o.userData && o.userData.isHitbox)) return;
      if (o.isInstancedMesh) {
        // r147 的 Box3.setFromObject 不展开实例矩阵:合批网格(键帽/主板小件)
        // 会被算成原始几何那么小 → 命中盒缩水。逐实例 包围盒×世界阵 展开。
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, _im4);
          _im4.premultiply(o.matrixWorld);
          _ib.copy(o.geometry.boundingBox).applyMatrix4(_im4);
          if (_ib.isEmpty()) continue;
          if (!has) { box.copy(_ib); has = true; } else box.union(_ib);
        }
        return;
      }
      const b = new THREE.Box3().setFromObject(o);
      if (b.isEmpty()) return;
      if (!has) { box.copy(b); has = true; } else box.union(b);
    });
    return has ? box : new THREE.Box3().setFromObject(obj);
  }

  /** 文字标签注册:常驻文字默认隐藏,悬停所属部件(或任一入口)才显示 */
  function collectLabels(node) {
    mgr.labelReg = [];
    node.traverse((o) => {
      if (!o.isSprite) return;
      // F6 修复:Sprite 是纯装饰(提示文字/标签),禁用射线 —— 否则提示牌
      // 的朝屏面片会挡住其覆盖范围内所有部件的悬停/点击(整机节点的
      // "点击光环"提示牌曾让键盘/触控板/充电器全部悬停失效)。
      o.raycast = () => {};
      let a = o.parent, key = '__node';
      while (a) {
        if (a.userData && a.userData.childNode) { key = a.userData.childNode.id; break; }
        a = a.parent;
      }
      o.visible = false;
      o.userData.baseOpacity = o.material.opacity;
      mgr.labelReg.push({ sprite: o, key });
    });
  }

  function setLabelsVisible(hoveredId) {
    if (!mgr.labelReg) return;
    for (const r of mgr.labelReg) {
      r.sprite.visible = !!hoveredId && (r.key === hoveredId || r.key === '__node');
    }
  }

  function buildProxies(node) {
    clearProxies();
    for (const child of node.children) {
      const marker = mgr.currentGroup.getObjectByName(child.id);
      if (marker) {
        marker.userData.childNode = child;
        marker.userData.isMarker = true;
        mgr.proxies.push(marker);
        // 组入口的包围盒中心可能落在元件之间的空隙(射线会漏检),
        // 加一个不可见命中盒让"点击部件区域任意位置"生效;尺寸取精确包围盒(不再膨胀)
        const box = preciseMeshBox(marker);
        const size = box.getSize(new THREE.Vector3());
        if (size.lengthSq() > 0) {
          const worldCenter = box.getCenter(new THREE.Vector3());
          const inv = new THREE.Matrix4().copy(marker.matrixWorld).invert();
          const localCenter = worldCenter.applyMatrix4(inv);
          const hit = new THREE.Mesh(
            new THREE.BoxGeometry(
              Math.max(size.x, 0.02), Math.max(size.y, 0.02), Math.max(size.z, 0.02)),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          hit.position.copy(localCenter);
          const ws = marker.getWorldScale(new THREE.Vector3());
          hit.geometry.scale(1 / ws.x, 1 / ws.y, 1 / ws.z);
          hit.userData.isHitbox = true;
          marker.add(hit);
        }
        continue;
      }
      // 回退:精确落点的地面光环标记(不再使用大球)
      const cfg = child.proxy || {};
      const size = cfg.size || Math.min(Math.max(child.cameraDistance * 0.28, 0.22), 0.3);
      const idx = mgr.proxies.length;
      const spread = Math.max(node.children.length, 1);
      const p = new THREE.Group();
      p.position.set(...(cfg.position || [(idx - (spread - 1) / 2) * 0.75, 0.02, 0.9]));
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(size * 0.9, size * 0.09, 10, 40),
        new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.5 }));
      ring.rotation.x = Math.PI / 2;
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(size * 0.14, size * 0.14, 1.0, 10),
        new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
      core.position.y = 0.5;
      const labCv = document.createElement('canvas');
      labCv.width = 512; labCv.height = 128; // 2x 绘制:DPR>1 悬停文字不虚
      const lcg = labCv.getContext('2d');
      lcg.font = 'bold 60px "Microsoft YaHei", monospace';
      lcg.textAlign = 'center';
      lcg.fillStyle = '#8fd4ff';
      lcg.fillText(child.label.slice(0, 12), 256, 84);
      const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(labCv), transparent: true, depthWrite: false, depthTest: false }));
      lab.renderOrder = 10;
      lab.scale.set(1.1, 0.275, 1);
      lab.position.y = 1.15;
      p.add(ring, core, lab);
      p.userData = { childNode: child, wire: ring, core, hoverAmt: 0, isMarker: false };
      mgr.currentGroup.add(p);
      mgr.proxies.push(p);
    }
    collectLabels(mgr.currentGroup);
    renderPartList(node);
    syncModeButtons();
  }

  /* ----- G1:当前节点部件列表(显隐 / 定位) ----- */
  function renderPartList(node) {
    const el = document.getElementById('part-list');
    if (!el) return;
    el.innerHTML = '';
    const kids = node.children || [];
    if (!kids.length) { el.style.display = 'none'; return; }
    let shown = 0;
    for (const child of kids) {
      const proxy = mgr.proxies.find((p) => p.userData.childNode === child);
      if (!proxy) continue;
      const row = document.createElement('div');
      row.className = 'part-row';
      const eye = document.createElement('span');
      eye.className = 'part-eye' + (proxy.visible ? '' : ' off');
      eye.textContent = proxy.visible ? '●' : '○';
      eye.title = '显示 / 隐藏';
      eye.addEventListener('click', () => {
        proxy.visible = !proxy.visible;
        eye.textContent = proxy.visible ? '●' : '○';
        eye.classList.toggle('off', !proxy.visible);
      });
      const name = document.createElement('span');
      name.className = 'part-name';
      name.textContent = child.label;
      name.title = '定位到该部件';
      name.addEventListener('click', () => { if (proxy.visible) focusPart(proxy); });
      // R3:除了"定位"再给一个明确的进入按钮 ——
      // 键帽铺满键盘区域时,3D 上点不到键盘托盘边缘,只靠 3D 点击无法进入
      const go = document.createElement('span');
      go.className = 'part-go';
      go.textContent = '›';
      go.title = '进入该部件';
      go.addEventListener('click', (ev) => {
        ev.stopPropagation();
        // 部件被"眼睛"关掉时也要能进入:先恢复可见,再导航(旧实现在这里静默 return)
        if (!proxy.visible) {
          proxy.visible = true;
          eye.textContent = '●';
          eye.classList.remove('off');
        }
        enterChild(proxy);
      });
      row.appendChild(eye);
      row.appendChild(name);
      row.appendChild(go);
      el.appendChild(row);
      shown++;
    }
    el.style.display = shown ? 'flex' : 'none';
  }

  /* ----- F:悬停细描边 + 隔离模式 -----
   * 旧实现是黄色 BoxHelper + 整体 emissive 染色:包围盒读作“示意图”,
   * 染色会让金属整片发光。现在改为沿真实几何轮廓的细线(合并为 1 次
   * draw call),不加发光、不改材质。 */
  const _edgeCache = new WeakMap();
  const _outlineV = new THREE.Vector3();
  const _keepMats = new Set();
  const _dimBackup = new Map();

  function matsOf(o) { return Array.isArray(o.material) ? o.material : [o.material]; }

  function edgesFor(geo) {
    let e = _edgeCache.get(geo);
    if (!e) {
      e = new THREE.EdgesGeometry(geo, 28);
      _edgeCache.set(geo, e);
    }
    return e;
  }

  /** 把一个部件所有网格的轮廓边合并成一个 LineSegments(1 次 draw call) */
  function buildOutline(obj) {
    let count = 0;
    obj.traverse((o) => {
      if (!o.isMesh || o.userData.isHitbox || o.userData.noOutline) return;
      count += o.isInstancedMesh ? o.count : 1; // 合批键帽按实例数计,阈值口径不变
    });
    // 整机级高亮会生成上万条边,不值得:超过阈值的部件只保留提示文字
    if (count === 0 || count > 220) return null;
    obj.updateWorldMatrix(true, true);
    const pos = [];
    const _im4 = new THREE.Matrix4();
    obj.traverse((o) => {
      if (!o.isMesh || o.userData.isHitbox || o.userData.noOutline) return;
      const a = edgesFor(o.geometry).attributes.position.array;
      if (o.isInstancedMesh) {
        // 实例网格:逐实例 世界阵 × 实例阵 变换几何边(键盘合批后键帽在此)
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, _im4);
          _im4.premultiply(o.matrixWorld);
          for (let k = 0; k < a.length; k += 3) {
            _outlineV.set(a[k], a[k + 1], a[k + 2]).applyMatrix4(_im4);
            pos.push(_outlineV.x, _outlineV.y, _outlineV.z);
          }
        }
        return;
      }
      for (let i = 0; i < a.length; i += 3) {
        _outlineV.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(o.matrixWorld);
        pos.push(_outlineV.x, _outlineV.y, _outlineV.z);
      }
    });
    if (!pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x9fe0ff, transparent: true, opacity: 0.92, depthWrite: false,
    });
    const line = new THREE.LineSegments(geo, mat);
    line.renderOrder = 2;
    line.frustumCulled = false;
    line.userData.isOutline = true;
    scene.add(line);
    return line;
  }

  function removeOutline() {
    if (!mgr.outline) return;
    scene.remove(mgr.outline);
    mgr.outline.geometry.dispose();
    mgr.outline.material.dispose();
    mgr.outline = null;
  }

  /** 隔离模式:除目标外的材质压到 0.34 —— 0.12 时深色键帽在深色机身上等于消失,
   * 用户看到的是"点键盘周围,键盘不见了"。保留轮廓仍能分辨上下文。 */
  function clearDim() {
    _dimBackup.forEach((v, m) => {
      m.transparent = v.t;
      m.opacity = v.o;
      m.depthWrite = v.d;
    });
    _dimBackup.clear();
    _keepMats.clear();
  }

  function applyDim(root, keep) {
    clearDim();
    keep.traverse((o) => { if (o.isMesh) matsOf(o).forEach((m) => _keepMats.add(m)); });
    root.traverse((o) => {
      if (!o.isMesh) return;
      matsOf(o).forEach((m) => {
        if (!m || _keepMats.has(m)) return;
        if (!_dimBackup.has(m)) _dimBackup.set(m, { t: m.transparent, o: m.opacity, d: m.depthWrite });
        m.transparent = true;
        m.opacity = Math.min(m.opacity, 0.34);
        m.depthWrite = false;
      });
    });
  }

  function setHovered(p) {
    if (mgr.hovered === p) return;
    removeOutline();
    if (mgr.hovered && !mgr.hovered.userData.isMarker) {
      mgr.hovered.userData.wire.material.color.setHex(ACCENT);
    }
    mgr.hovered = p;
    if (p) {
      mgr.lastHovered = p;
      if (p.userData.isMarker) {
        mgr.outline = buildOutline(p);
      } else {
        p.userData.wire.material.color.setHex(HOVER);
      }
      const label = p.userData.childNode ? p.userData.childNode.label : '';
      let hint;
      if (mgr.isolated) hint = '◎ 已隔离 · I / ESC 取消';
      else if (mgr.focused === p) hint = '↳ 再点一次进入:' + label + ' · ESC 取消聚焦';
      else hint = '↳ 点击聚焦:' + label + ' · I 隔离';
      LX.ui.infoPanel.setHint(hint);
      renderer.domElement.style.cursor = 'pointer';
    } else {
      LX.ui.infoPanel.setHint(mgr.isolated
        ? '◎ 已隔离 · I / ESC 取消'
        : (mgr.focused ? '◎ 已聚焦 · 再点一次进入 · ESC 取消聚焦' : ''));
      renderer.domElement.style.cursor = '';
    }
    setLabelsVisible(p ? p.userData.childNode.id : null); // 悬停部件 → 显示其标注
  }

  /** F2:点击聚焦 —— 相机缓动到该部件,其余材质压到 0.12;再点一次才下钻 */
  function focusPart(proxy) {
    if (mgr.transitioning || !proxy) return;
    const child = proxy.userData.childNode;
    const box = proxy.userData.isMarker
      ? preciseMeshBox(proxy)
      : new THREE.Box3().setFromObject(proxy);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const dir = camera.position.clone().sub(controls.target).normalize();
    const curDist = camera.position.distanceTo(controls.target);
    // 0.85 = 主体占画面 85%;但包围盒取景对大件（整块主板）可能算出比当前更远的距离，
    // 所以用 curDist*0.82 作为上限：聚焦必须靠近，至少拉近 18%
    const d = Math.min(Math.max(fitDistanceBox(box, dir, 0.85), 0.42), curDist * 0.82);
    mgr.isolated = null;   // 聚焦接管压暗
    mgr.focused = proxy;
    applyDim(mgr.currentGroup, proxy);
    flyCamera(center.clone().addScaledVector(dir, d), center, 1.05, LX.Ease.inOutCubic);
    LX.ui.infoPanel.setHint('↳ 再点一次进入:' + (child ? child.label : '') + ' · ESC 取消聚焦');
  }

  /** 取消聚焦并回到当前节点的默认取景 */
  function clearFocus(restoreCam) {
    if (!mgr.focused) return false;
    mgr.focused = null;
    clearDim();
    if (restoreCam && !mgr.transitioning) {
      const f = framingFor(mgr.stack[mgr.stack.length - 1], null, meshBounds(mgr.currentGroup));
      flyCamera(f.pos, f.target, 0.9, LX.Ease.inOutCubic);
    }
    return true;
  }

  /** 隔离当前悬停(或最后悬停)的部件:其余材质降到 0.12 */
  LX.toggleIsolate = () => {
    if (mgr.isolated) {
      mgr.isolated = null;
      clearDim();
      syncModeButtons();
      return false;
    }
    const target = mgr.hovered || mgr.lastHovered;
    if (!target || !mgr.currentGroup) return false;
    mgr.focused = null; // 隔离接管压暗
    mgr.isolated = target;
    applyDim(mgr.currentGroup, target);
    syncModeButtons();
    return true;
  };

  /** F3/G2:设置爆炸程度(0~1)。相机只在 0 ↔ >0 跨越时拉远/复位 */
  function explodeCamera(on) {
    if (on) {
      const dir = camera.position.clone().sub(controls.target).normalize();
      const cur = camera.position.distanceTo(controls.target);
      flyCamera(controls.target.clone().addScaledVector(dir, cur * 1.5), controls.target.clone(), 0.9, LX.Ease.inOutCubic);
    } else {
      const f = framingFor(mgr.stack[mgr.stack.length - 1], null, meshBounds(mgr.currentGroup));
      flyCamera(f.pos, f.target, 0.9, LX.Ease.inOutCubic);
    }
  }

  LX.setExplode = (v) => {
    if (mgr.transitioning) return false;
    const g = mgr.currentGroup;
    if (!g || !g.userData.setExplode) return false;
    const next = Math.min(Math.max(Number(v) || 0, 0), 1);
    const wasOn = explodeTarget > 0.001;
    const isOn = next > 0.001;
    if (isOn && mgr.focused) { mgr.focused = null; clearDim(); }
    explodeTarget = next;
    if (isOn && !wasOn) explodeCamera(true);
    if (!isOn && wasOn) explodeCamera(false);
    syncModeButtons();
    return true;
  };

  /** F3:爆炸开关(0/1),返回新状态 */
  LX.toggleExplode = () => {
    const next = explodeTarget > 0.5 ? 0 : 1;
    return LX.setExplode(next) ? next > 0.5 : false;
  };

  function clearProxies() {
    setHovered(null);
    setLabelsVisible(null);
    mgr.proxies.length = 0;
    removeOutline();
    mgr.isolated = null;
    mgr.focused = null;
    clearDim();
    explodeK = 0;
    explodeV = 0;
    explodeTarget = 0;
    const pl = document.getElementById('part-list');
    if (pl) { pl.innerHTML = ''; pl.style.display = 'none'; }
  }

  /* ----- 面包屑 / 信息面板 / 节点专属 UI ----- */
  const breadcrumbEl = document.getElementById('breadcrumb');

  function renderPanel(node) {
    LX.ui.infoPanel.render(node);
    toggleOverlays(node);
  }

  /* ----- 模块导航栏:全树目录,点击任意模块直接跳转(快速teleport,不逐级运镜) ----- */
  function findPath(id) {
    let found = null;
    (function walk(node, path) {
      if (found) return;
      path.push(node);
      if (node.id === id) { found = path.slice(); return; }
      for (const c of node.children) walk(c, path);
      path.pop();
    })(mgr.stack[0], []);
    return found;
  }
  LX.navigateTo = (id) => {
    if (mgr.transitioning) { queueNav(id); return; } // 过渡中的跳转排队,不静默丢弃
    const idx = mgr.stack.findIndex((n) => n.id === id);
    if (idx >= 0) { jumpTo(idx); return; } // 已在当前链上:普通返回即可
    const path = findPath(id);
    if (!path) return;
    setHovered(null);
    clearProxies();
    disposeGroup(mgr.currentGroup);
    mgr.stack = path;
    const target = path[path.length - 1];
    mgr.currentGroup = buildNode(target);
    const f = framingFor(target,
      target.frameDir ? new THREE.Vector3(...target.frameDir).normalize() : null,
      meshBounds(mgr.currentGroup));
    camera.position.copy(f.pos);
    controls.target.copy(f.target);
    controls.update();
    mgr.currentGroup.scale.setScalar(0.6);
    buildProxies(target);
    renderBreadcrumb();
    renderPanel(target);
    addTween({
      duration: 0.45, ease: LX.Ease.outCubic,
      onUpdate: (e) => { if (mgr.currentGroup) mgr.currentGroup.scale.setScalar(0.6 + 0.4 * e); },
      onComplete: () => { if (pcPending) { pcPending = false; enterPC(); } },
    });
  };
  function renderNav() {
    const el = document.getElementById('nav-tree');
    if (!el) return;
    const cur = mgr.stack[mgr.stack.length - 1].id;
    el.innerHTML = '';
    (function walk(node, depth) {
      const d = document.createElement('div');
      d.className = 'nav-item' + (node.id === cur ? ' active' : '');
      d.style.paddingLeft = (10 + depth * 13) + 'px';
      d.textContent = node.label;
      d.addEventListener('click', () => { if (node.id !== cur) LX.navigateTo(node.id); });
      el.appendChild(d);
      node.children.forEach((c) => walk(c, depth + 1));
    })(mgr.stack[0], 0);
    applyNavFilter();
  }

  /* ----- G1:模块搜索 ----- */
  let navQuery = '';
  function applyNavFilter() {
    document.querySelectorAll('#nav-tree .nav-item').forEach((el) => {
      el.style.display = (!navQuery || el.textContent.toLowerCase().indexOf(navQuery) >= 0) ? '' : 'none';
    });
  }

  function renderBreadcrumb() {
    LX.ui.breadcrumb.render(breadcrumbEl, mgr.stack, jumpTo);
    const d = document.createElement('span');
    d.style.cssText = 'margin-left:10px;color:#5a6572;font-size:11px;white-space:nowrap';
    d.textContent = `层级 ${mgr.stack.length}`;
    breadcrumbEl.appendChild(d);
    renderNav();
  }

  function toggleOverlays(node) {
    // E04 修复:screen 与 display 是同一模块的两个入口,共享 display-panel
    const PANEL_ALIAS = { screen: 'display' };
    const effId = PANEL_ALIAS[node.id] || node.id;
    document.querySelectorAll('.overlay-panel').forEach((p) => {
      p.style.display = p.dataset.node === effId ? '' : 'none';
    });
    // M1:面板显示后把控件同步到持久设备状态(滑块/刷新率不再停在 HTML 静态初值)
    try { if (LX.ui.deviceControls) LX.ui.deviceControls.syncPanel(effId); }
    catch (e) { /* 同步失败不阻塞导航 */ }
    // F4:按当前节点重建机位按钮条(通用 4 键 + 节点专属机位)
    const nodeBtns = document.getElementById('view-node-btns');
    if (nodeBtns) {
      nodeBtns.innerHTML = '';
      (node.views || []).forEach((v) => {
        if (['front', 'hero', 'top', 'close'].indexOf(v.id) >= 0) return; // 通用键已存在
        const b = document.createElement('button');
        b.dataset.view = v.id;
        b.textContent = v.label;
        b.addEventListener('click', () => LX.viewPreset(v.id));
        nodeBtns.appendChild(b);
      });
      nodeBtns.style.display = node.views && node.views.length ? '' : 'none';
    }
  }

  /* ----- 跟随镜头(汇编运行时跟随活跃数据胶囊) ----- */
  const followTmp = new THREE.Vector3();
  const followDir = new THREE.Vector3();
  const FOLLOW_DIST = 2.4 * FOV_COMP;
  function updateFollow(dt) {
    if (!mgr.followObj) return;
    mgr.followObj.getWorldPosition(followTmp);
    controls.target.lerp(followTmp, Math.min(dt * 4.5, 1));
    // 保持固定跟随距离:沿当前视线方向把相机稳定在目标外 2.4 个单位
    followDir.copy(camera.position).sub(controls.target);
    const d = followDir.length() || 1;
    camera.position.copy(controls.target).addScaledVector(followDir.divideScalar(d), FOLLOW_DIST);
    // 抬高俯视分量:避免镜头贴着流水线隧道平视穿模
    const wantY = controls.target.y + 1.05;
    camera.position.y += (wantY - camera.position.y) * Math.min(dt * 3, 1);
  }

  function refreshGrid() { /* 网格已移除:保留空实现兼容调用点 */ }

  /* ----- 导航(纪录片式运镜) ----- */
  /* R2:舞台安全区 = 视口扣除顶栏/信息面板/镜头条/提示条/右侧交互面板后的区域。
   * 取景时把模型(原点)投影到安全区中心 —— 面板展开/折叠/小屏都不再遮挡主体(C05)。 */
  function stageSafeRect() {
    const w0 = Math.max(window.innerWidth, 1), h0 = Math.max(window.innerHeight, 1);
    let left = 0, top = 0, right = w0, bottom = h0;
    const shrink = (el, side, pad) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      if (side === 'top') top = Math.max(top, r.bottom - (pad || 0));
      if (side === 'bottom') bottom = Math.min(bottom, r.top + (pad || 0));
      if (side === 'left') left = Math.max(left, r.right + (pad || 0));
      if (side === 'right') right = Math.min(right, r.left - (pad || 0));
    };
    shrink(document.getElementById('top'), 'top', 26); // 渐变底允许模型少量压边
    const panel = document.getElementById('panel');
    if (panel && !panel.classList.contains('collapsed')) {
      shrink(document.getElementById('panel-inner'), 'bottom', -10);
    }
    const strip = document.getElementById('view-strip');
    if (strip && getComputedStyle(strip).display !== 'none') shrink(strip, 'left', 10);
    const hint = document.getElementById('hint-bar');
    if (hint && getComputedStyle(hint).display !== 'none') shrink(hint, 'bottom', -4);
    const overlay = [...document.querySelectorAll('.overlay-panel')].find((p) => p.style.display !== 'none');
    if (overlay) shrink(overlay, 'right', 10);
    const w = Math.max(right - left, 120), h = Math.max(bottom - top, 120);
    return { left, top, w, h, cx: left + w / 2, cy: top + h / 2, w0, h0 };
  }

  function framingFor(node, fromDir, bounds) {
    const dir = fromDir || camera.position.clone().sub(controls.target).normalize();
    // 竖屏/窄屏视锥横向窄:拉远取景,避免机身左右(键盘两端)被裁掉
    const fit = window.innerWidth / window.innerHeight < 1 ? 1.4 : 1;
    const dirN = dir.clone().normalize();
    const baseDist = node.cameraDistance * fit * FOV_COMP;
    // 手机竖屏 UI 占位大 → 安全区很小,旧逻辑会把相机推到 50+ 距离(主体落到画面外)。
    // 限制:距离不超过标称的 2.6 倍,且安全区占比不低于 42%(保可见性优先于填满安全区)。
    const maxDist = baseDist * 2.6;
    let dist = baseDist;
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dirN).normalize();
    const up = new THREE.Vector3().crossVectors(dirN, right).normalize();
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanH = tanV * camera.aspect;
    let target = new THREE.Vector3(0, 0, 0);
    let pos = dirN.clone().multiplyScalar(dist);
    // 手机竖屏:安全区补偿在大 FOV 差/小视口下会把主体推出画面 ——
    // 直接用"包围盒中心 + 全屏适配距离"的简单规则,保证主体始终居中完整。
    if (window.innerWidth < 720 && bounds && !bounds.isEmpty()) {
      const bc = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      let d = Math.max(baseDist * 0.9, fitDistanceBox(bounds, dirN, 0.86));
      // 实测投影迭代:目标 = 包围盒占全屏 86%(竖屏下横向是限制项)
      for (let k = 0; k < 4; k++) {
        camera.position.copy(bc).addScaledVector(dirN, d);
        camera.lookAt(bc);
        camera.updateMatrixWorld(true);
        let minX = 9, maxX = -9, minY = 9, maxY = -9;
        for (let i = 0; i < 8; i++) {
          const v = new THREE.Vector3(
            (i & 1 ? 0.5 : -0.5) * size.x, (i & 2 ? 0.5 : -0.5) * size.y, (i & 4 ? 0.5 : -0.5) * size.z)
            .add(bc).project(camera);
          minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
        }
        const ratio = Math.max((maxX - minX) / 1.72, (maxY - minY) / 1.72);
        if (!(ratio > 0.01) || Math.abs(ratio - 1) < 0.03) break;
        d = Math.min(d * ratio, 58);
      }
      window.__frameDbg = { mobile: true, d: +d.toFixed(2), bc: bc.toArray().map((n) => +n.toFixed(2)), pos: bc.clone().addScaledVector(dirN, d).toArray().map((n) => +n.toFixed(2)) };
      return { pos: bc.clone().addScaledVector(dirN, d), target: bc };
    }
    window.__frameDbg = { mobile: false, iw: window.innerWidth, hasBounds: !!(bounds && !bounds.isEmpty()) };
    // R2(C05):安全区取景 —— ① 面板展开时按"调校值与安全区适配值的较大者"
    // 定距(只允许拉远保完整轮廓,不拉近破细节);② 模型包围盒中心
    // (而非原点)对齐安全区中心,开盖屏幕不再顶出画面。
    try {
      const rect = stageSafeRect();
      if (bounds && !bounds.isEmpty()) {
        // 目标:包围盒占安全区 ~80%(换算成全帧 NDC 比例);角点公式做初值,
        // 再用实测投影迭代校正两次(角点公式对深 box 收敛偏保守)
        const sizeB = bounds.getSize(new THREE.Vector3());
        const fillW = Math.max(0.80 * rect.w / rect.w0, 0.42);
        const fillH = Math.max(0.80 * rect.h / rect.h0, 0.42);
        const fill = Math.min(fillW, fillH);
        dist = Math.min(Math.max(dist, fitDistanceBox(bounds, dirN, fill)), maxDist);
        const bcen = bounds.getCenter(new THREE.Vector3());
        for (let k = 0; k < 2; k++) {
          camera.position.copy(bcen).addScaledVector(dirN, dist);
          camera.lookAt(bcen);
          camera.updateMatrixWorld(true);
          let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
          for (let i = 0; i < 8; i++) {
            const v = new THREE.Vector3(
              (i & 1 ? 0.5 : -0.5) * sizeB.x, (i & 2 ? 0.5 : -0.5) * sizeB.y, (i & 4 ? 0.5 : -0.5) * sizeB.z).add(bcen);
            const pv = v.project(camera);
            minX = Math.min(minX, pv.x); maxX = Math.max(maxX, pv.x);
            minY = Math.min(minY, pv.y); maxY = Math.max(maxY, pv.y);
          }
          // NDC 跨度是全宽的 2 倍,fill 是"占全帧比例",比较前必须 /2
          const ratio = Math.max((maxX - minX) / (2 * fillW), (maxY - minY) / (2 * fillH));
          if (!(ratio > 0.01) || Math.abs(ratio - 1) < 0.02) break;
          // R3 修复:ratio = 实测占比 / 目标占比,>1 表示"太大",必须沿视线后退;
          // 旧实现写反(除以 ratio)会把相机越推越近,整机开盖后一直被裁切。
          dist = Math.min(Math.max(baseDist, dist * ratio), maxDist);
        }
        pos = dirN.clone().multiplyScalar(dist);
      }
      const bc = bounds && !bounds.isEmpty() ? bounds.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 0, 0);
      const rel = bc.clone().sub(target);
      const dcx = (rect.cx / rect.w0) * 2 - 1 - rel.dot(right) / (dist * tanH);
      const dcy = 1 - (rect.cy / rect.h0) * 2 - rel.dot(up) / (dist * tanV);
      const shift = right.multiplyScalar(-dcx * tanH * dist).add(up.multiplyScalar(-dcy * tanV * dist));
      pos.add(shift);
      target = target.add(shift);
    } catch (e) { window.__framingErr = (e && e.message) || String(e); /* 安全区计算失败按全屏取景 */ }
    // FOV_COMP:把 fov 35 换算回原 fov 50 的等效距离
    return { pos, target };
  }

  /* ----- D 摄影:包围盒取景 + 镜头预设 ----- */
  // 只统计真实网格:Sprite 标签会把包围盒拉大,导致镜头退得太远
  function meshBounds(group) {
    const box = new THREE.Box3();
    let has = false;
    const skip = (o) => { // 隐形命中盒 / 贴花 / 外接配件(充电器、鼠标、线缆)不参与取景
      for (let p = o; p; p = p.parent) {
        if (p.userData && (p.userData.isHitbox || p.userData.noBounds)) return true;
        if (p === group) break;
      }
      return false;
    };
    const _im = new THREE.Matrix4();
    const _ib = new THREE.Box3();
    group.traverse((o) => {
      if (!o.isMesh || skip(o)) return;
      if (o.isInstancedMesh) {
        // R3 修复:r147 的 Box3.setFromObject 不展开实例矩阵。
        // 键帽/字符片/螺钉等合批网格会被当成"几何原始尺寸在原点",
        // 取景包围盒因此被拉偏(整机曾出现主体偏下、开盖后顶出画面)。
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, _im);
          _im.premultiply(o.matrixWorld);
          _ib.copy(o.geometry.boundingBox).applyMatrix4(_im);
          if (_ib.isEmpty()) continue;
          if (!has) { box.copy(_ib); has = true; } else box.union(_ib);
        }
        return;
      }
      const b = new THREE.Box3().setFromObject(o);
      if (!has) { box.copy(b); has = true; } else box.union(b);
    });
    return has ? box : new THREE.Box3().setFromObject(group);
  }

  const _fitV = new THREE.Vector3();
  /** 让包围盒在画面里占 fill(0.72/0.95)时所需的相机距离 */
  function fitDistanceBox(box, dir, fill) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const fwd = dir.clone().normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), fwd);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    right.normalize();
    const up = new THREE.Vector3().crossVectors(fwd, right).normalize();
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const tanV = Math.tan(vFov / 2);
    const tanH = Math.tan(hFov / 2);
    // 逐角求解:每个角到相机的深度 + 它在该方向上需要的距离,取最大值。
    // 不能用“最远点”统一加,"半个体对角线"会把镜头推得太远。
    // 角点量(±size/2)已是相对包围盒中心的偏移 —— 不能再减 center,
    // 否则离原点远的盒子(屏幕/内部部件)会被额外撑远 |c·up|/tanV/fill
    // (Q3 修复:屏幕阅读机位因此飞到 2.6 倍远)。
    let need = 0;
    for (let i = 0; i < 8; i++) {
      _fitV.set(
        (i & 1 ? 0.5 : -0.5) * size.x,
        (i & 2 ? 0.5 : -0.5) * size.y,
        (i & 4 ? 0.5 : -0.5) * size.z);
      const z = _fitV.dot(fwd);
      const x = Math.abs(_fitV.dot(right));
      const y = Math.abs(_fitV.dot(up));
      need = Math.max(need, z + y / tanV / fill, z + x / tanH / fill);
    }
    return need;
  }

  function fitDistance(group, dir, fill) {
    return fitDistanceBox(meshBounds(group), dir, fill);
  }

  const VIEW_PRESETS = {
    front: new THREE.Vector3(0, 0.16, 1), // 正面:看 A 面/屏幕,像官方主图
    hero: new THREE.Vector3(0.66, 0.42, 1), // 45 度:默认产品视角
    top: new THREE.Vector3(0.02, 1, 0.16), // 俯视:看键盘/内部布局
  };

  /** 镜头预设:按当前节点包围盒重新取景,缓动飞行(1/2/3/4 或左下角按钮) */
  LX.viewPreset = (name) => {
    if (mgr.transitioning || !mgr.currentGroup) return;
    // F4:节点自定义机位优先(经过验收的固定构图,精确 pos/tgt)
    const curNode = mgr.stack[mgr.stack.length - 1];
    if (curNode && curNode.views) {
      const v = curNode.views.find((x) => x.id === name);
      if (v) {
        // Q3:动态机位 —— 按目标包围盒重新取景(屏幕阅读等,随视口自适应)
        if (v.dynamic === 'screen') {
          const sm = mgr.currentGroup.getObjectByName('screen');
          const mesh = sm && sm.children[0];
          if (mesh) {
            const box = new THREE.Box3().setFromObject(mesh);
            if (!box.isEmpty()) {
              /* 阅读机位 = 屏幕占满"安全区"(避开左侧机位条/右上面板后的整个舞台),
               * 面板展开时安全区只剩上面约 40%,屏会很小且被面板压住 ——
               * 所以先走真实交互路径折叠面板(点 header,和用户点一样),
               * 等布局稳定后再按新安全区取景。 */
              const panel = document.getElementById('panel');
              const hdr = document.getElementById('panel-header');
              const needCollapse = panel && !panel.classList.contains('collapsed') && hdr;
              if (needCollapse) hdr.click();
              const frameIt = () => {
                if (mgr.stack[mgr.stack.length - 1] !== curNode) return; // 已离开该节点
                const b2 = new THREE.Box3().setFromObject(mesh);
                if (b2.isEmpty()) return;
                const dir = new THREE.Vector3(0, 0.16, 1).normalize();
                // cameraDistance 取极小:这里只需要"装进安全区",不要节点级最小距离
                const f = framingFor({ cameraDistance: 0.02 }, dir, b2);
                flyCamera(f.pos, f.target, needCollapse ? 0.5 : 1.1, LX.Ease.inOutCubic);
              };
              if (needCollapse) setTimeout(frameIt, 380); else frameIt();
              return;
            }
          }
        }
        // 教学视图:可指定需要临时隐藏的遮挡件(如看线缆层需移开主板/底盖);
        // 每次切视图先恢复上一次隐藏的部件,离开节点时组销毁自动复原
        if (!mgr._viewHidden) mgr._viewHidden = [];
        for (const o of mgr._viewHidden) o.visible = true;
        mgr._viewHidden = [];
        if (v.hide) for (const nm of v.hide) {
          const o = mgr.currentGroup.getObjectByName(nm);
          if (o && o.visible) { o.visible = false; mgr._viewHidden.push(o); }
        }
        if (v.collapsePanel) {
          const pnl = document.getElementById('panel');
          const hdr = document.getElementById('panel-header');
          if (pnl && !pnl.classList.contains('collapsed') && hdr) hdr.click();
        }
        flyCamera(
          new THREE.Vector3(...v.pos),
          new THREE.Vector3(...v.tgt), 1.1, LX.Ease.inOutCubic);
        return;
      }
    }
    const g = mgr.currentGroup;
    const dir = name === 'close'
      ? camera.position.clone().sub(controls.target).normalize()
      : (VIEW_PRESETS[name] || VIEW_PRESETS.hero).clone().normalize();
    const box = meshBounds(g);
    const center = box.getCenter(new THREE.Vector3());
    // fill = 主体在画面里占的比:普通预设 0.72(与节点默认取景同量级),特写 0.95
    const d = fitDistance(g, dir, name === 'close' ? 0.95 : 0.72);
    flyCamera(center.clone().addScaledVector(dir, d), center, 1.1, LX.Ease.inOutCubic);
  };

  /** 进入子节点:拉远看整体 → 俯冲入口 → 构建子模型 → 推进取景 */
  function enterChild(proxy) {
    const child = proxy.userData.childNode;
    if (!child) return;
    if (mgr.transitioning) { queueNav(child.id); return; } // 过渡中的点击不丢,结束后补发

    mgr.transitioning = true;
    controls.enabled = false;
    setHovered(null);
    // F:下钻前清掉聚焦/隔离,否则运镜会带着一片半透明
    mgr.isolated = null;
    mgr.focused = null;
    clearDim();

    const startDist = camera.position.distanceTo(controls.target);

    // 第一段:拉远看清整体
    const awayDir = camera.position.clone().sub(controls.target).normalize();
    const pullPos = controls.target.clone().add(awayDir.clone().multiplyScalar(startDist * 1.45));
    flyCamera(pullPos, controls.target.clone(), 0.45, LX.Ease.outCubic, () => {
      // 第二段:俯冲到入口前方(部件入口取包围盒中心)
      const diveTarget = proxy.userData.isMarker
        ? preciseMeshBox(proxy).getCenter(new THREE.Vector3())
        : proxy.getWorldPosition(new THREE.Vector3());
      const diveDir = diveTarget.clone().sub(camera.position).normalize();
      const divePos = diveTarget.clone().sub(diveDir.multiplyScalar(child.cameraDistance * 0.5 * FOV_COMP));
      flyCamera(divePos, diveTarget, 0.55, LX.Ease.inCubic, () => {
        // 交换模型:释放父模型,懒构建子模型
        disposeGroup(mgr.currentGroup);
        clearProxies();
        mgr.stack.push(child);
        mgr.currentGroup = buildNode(child);
        mgr.currentGroup.scale.setScalar(0.5);
        renderBreadcrumb();
        renderPanel(child);
        refreshGrid();

        // 第三段:推进到子节点取景,子模型舒展
        // R3:节点可用 frameDir 指定稳定的默认观察方向(内部/主板等扁平总成
        // 若沿用上一段的低角度视线,会以掠射角看机壳,读作"灰白金属")
        const dir = child.frameDir
          ? new THREE.Vector3(...child.frameDir).normalize()
          : VIEW_PRESETS.hero.clone().normalize();
        const f = framingFor(child, dir, meshBounds(mgr.currentGroup));
        flyCamera(f.pos, f.target, 0.9, LX.Ease.outCubic, () => {
          buildProxies(child);
          endTransition();
        }, startDist * 0.12);
        addTween({
          duration: 0.9, ease: LX.Ease.outCubic,
          onUpdate: (e) => mgr.currentGroup.scale.setScalar(0.5 + 0.5 * e),
        });
      });
      addTween({
        duration: 0.55, ease: LX.Ease.inCubic,
        onUpdate: (e) => mgr.currentGroup.scale.setScalar(1 - 0.4 * e),
      });
    });
  }

  /** 返回上层(可跨多级):构建祖先模型 → 弧线拉远 → 释放当前模型 */
  function jumpTo(index) {
    if (index >= mgr.stack.length - 1) return;
    if (mgr.transitioning) { queueNav(mgr.stack[index].id); return; } // 过渡中的返回同样排队
    mgr.transitioning = true;
    controls.enabled = false;
    setHovered(null);
    mgr.isolated = null;
    mgr.focused = null;
    clearDim();

    const toNode = mgr.stack[index];
    const toGroup = buildNode(toNode); // 目标模型立刻构建,"从内部退出来"
    mgr.stack = mgr.stack.slice(0, index + 1);
    mgr.followObj = null; // 离开节点即解除跟随

    // 返回时沿用当前视线方向;若该节点声明 frameDir,则用它保证稳定构图
    const dir = toNode.frameDir
      ? new THREE.Vector3(...toNode.frameDir).normalize()
      : camera.position.clone().sub(controls.target).normalize();
    const f = framingFor(toNode, dir, meshBounds(toGroup));
    const dist = camera.position.distanceTo(controls.target);
    flyCamera(f.pos, f.target, 1.15, LX.Ease.inOutCubic, () => {
      disposeGroup(mgr.currentGroup);
      mgr.currentGroup = toGroup;
      buildProxies(toNode);
      renderBreadcrumb();
      renderPanel(toNode);
      refreshGrid();
      endTransition();
    }, Math.max(dist * 0.25, 0.5)); // 弧线抬升,像从内部抽身出来

    const fromGroup = mgr.currentGroup;
    addTween({
      duration: 1.15, ease: LX.Ease.inOutCubic,
      onUpdate: (e) => fromGroup.scale.setScalar(Math.max(1 - e * 1.2, 0.001)),
    });
  }

  function goBack() {
    if (mgr.stack.length > 1) jumpTo(mgr.stack.length - 2);
  }

  /* ----- 拾取 ----- */
  function pickProxy() {
    try {
      pickProxyInner();
    } catch (err) {
      window.__errs = window.__errs || [];
      if (window.__errs.length < 20) window.__errs.push('PICK:' + ((err && err.message) || err).toString().slice(0, 200));
    }
  }
  /* G1:被隐藏的部件不应该还能被悬停/点击(three 的 Raycaster 不检查 visible) */
  function keysPickable() {
    /* 键盘节点里键帽同样要能按:那里是观察键程/字符的最近视图。
     * (旧实现在 keyboard 节点直接禁用键帽拾取,导致"按下动画看不见"没法就近看) */
    const kb = mgr.proxies.find((p) => p.userData.childNode && p.userData.childNode.id === 'keyboard');
    return !kb || kb.visible !== false;
  }

  function pickProxyInner() {
    if (PICK_DEBUG) return; // 调试拾取模式:由 debugPick 独占提示栏
    if (mgr.transitioning) { setHovered(null); return; }
    mgr.raycaster.setFromCamera(mgr.pointer, camera);

    // 键帽优先:悬停键帽时给出按压提示,不触发"进入机身"
    const keys = mgr.currentGroup && mgr.currentGroup.userData.keys;
    if (keys && keys.length && keysPickable()) {
      // 不递归:字符片是键帽子网格,递归会把“最近的字符片”当成命中目标
      const keyHit = mgr.raycaster.intersectObjects(keys, false)[0];
      if (keyHit) {
        setHovered(null);
        // 键盘节点里已经没有"进入键盘节点"这一层,提示要跟着节点变
        const inKb = mgr.stack[mgr.stack.length - 1].id === 'keyboard';
        LX.ui.infoPanel.setHint(inKb ? '⌨ 点击按键试按(1.5mm 键程,按下会变暗)' : '⌨ 点击按键试按 · 双击进入键盘节点');
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
    }

    const visibleProxies = mgr.proxies.filter((p) => p.visible !== false);
    if (visibleProxies.length === 0) { setHovered(null); return; }
    const hits = mgr.raycaster.intersectObjects(visibleProxies, true);
    if (hits.length) {
      // 精度优先:真实网格命中 > 隐形命中盒(命中盒只补空隙);
      // 同类中体积小者(更"具体")优先,体积相同取最近 —— 固定位置悬停判定准确
      const resolve = (h) => { let o = h.object; while (o && !o.userData.childNode) o = o.parent; return o; };
      let best = null, bestVol = Infinity, bestDist = Infinity;
      let hb = null, hbVol = Infinity, hbDist = Infinity;
      for (const h of hits) {
        const o = resolve(h);
        if (!o) continue;
        const size = preciseMeshBox(o).getSize(new THREE.Vector3());
        const vol = Math.max(size.x * size.y * size.z, 1e-9);
        if (h.object.userData.isHitbox === true) {
          if (vol < hbVol - 1e-9 || (Math.abs(vol - hbVol) < 1e-9 && h.distance < hbDist)) {
            hbVol = vol; hbDist = h.distance; hb = o;
          }
        } else if (vol < bestVol - 1e-9 || (Math.abs(vol - bestVol) < 1e-9 && h.distance < bestDist)) {
          bestVol = vol; bestDist = h.distance; best = o;
        }
      }
      setHovered(best || hb);
    } else {
      setHovered(null);
    }
  }

  /* ----- 调试拾取(?pick=1):悬停任意网格即在提示栏显示它的身份并描边 ----- */
  const PICK_DEBUG = new URLSearchParams(location.search).get('pick') === '1';
  let dbgOutline = null;
  function debugPick() {
    mgr.raycaster.setFromCamera(mgr.pointer, camera);
    const hit = mgr.raycaster.intersectObject(mgr.currentGroup, true)
      .find((h) => h.object.isMesh && h.object.material && h.object.material.visible !== false);
    const clearDbg = () => {
      if (!dbgOutline) return;
      scene.remove(dbgOutline);
      dbgOutline.geometry.dispose();
      dbgOutline.material.dispose();
      dbgOutline = null;
    };
    if (!hit) { LX.ui.infoPanel.setHint(''); clearDbg(); return; }
    const o = hit.object;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const nm = o.name || (o.parent && o.parent.name) || '(未命名)';
    const col = m && m.color ? '#' + m.color.getHexString() : '?';
    LX.ui.infoPanel.setHint('[pick] ' + nm + ' · ' + o.geometry.type + ' · ' + col +
      ' · y=' + hit.point.y.toFixed(3) + ' z=' + hit.point.z.toFixed(3));
    if (dbgOutline) clearDbg();
    dbgOutline = buildOutline(o);
  }

  renderer.domElement.addEventListener('pointermove', (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    mgr.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mgr.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    if (PICK_DEBUG) { debugPick(); return; }
    if (pcMode) {
      // T14:指点杆拖动 → 光标相对位移(拖出帽面继续有效)
      if (pcStick) {
        const dx = e.clientX - pcStick.x, dy = e.clientY - pcStick.y;
        if (dx || dy) {
          const c = LX.osCursor ? LX.osCursor() : { x: 512, y: 320 };
          pcStick.x = e.clientX; pcStick.y = e.clientY;
          if (LX.osMove) {
            LX.osMove(
              THREE.MathUtils.clamp(c.x + dx * PC_STICK_GAIN, 0, 1024),
              THREE.MathUtils.clamp(c.y + dy * PC_STICK_GAIN, 0, 640));
          }
        }
        return;
      }
      // 中键按住上下拖 = 滚轮
      if (pcScrollBtn) {
        const dy = e.clientY - pcScrollBtn.y;
        if (Math.abs(dy) >= 2) {
          pcScrollBtn.y = e.clientY;
          // 往上推 = 看更早的内容(scroll 增大):方向取反
          if (LX.osWheel) LX.osWheel(-dy * 0.12);
        }
        return;
      }
      // 真实鼠标移动 = 模拟电脑光标移动:屏幕直点为绝对命中;
      // 触控板接触中 → 相对位移增量(E09,抬起不跳位)
      const uv = pcScreenUV();
      if (uv) {
        osUV = uv;
        if (LX.osMove) LX.osMove(uv.x, uv.y);
        if (LX.osDragMove) LX.osDragMove(uv.x, uv.y); // 窗口拖动中:窗口跟随
        return;
      }
      if (pcPad) {
        const h = pcPadHit();
        if (h && LX.osCursor && LX.osMove) {
          const c = LX.osCursor();
          const nx2 = THREE.MathUtils.clamp(c.x + (h.nx - pcPad.nx) * 1024 * PC_PAD_SPEED, 0, 1024);
          const ny2 = THREE.MathUtils.clamp(c.y + (h.nz - pcPad.nz) * 640 * PC_PAD_SPEED, 0, 640);
          pcPad = h;
          LX.osMove(nx2, ny2);
          if (LX.osDragMove) LX.osDragMove(nx2, ny2);
        }
      }
      return;
    }
    // 触屏拖动视角时不拾取:拖动途中避免高亮跳变/误触(松开后按点按逻辑补拾取)
    if (e.pointerType === 'touch' && mgr.downPos) return;
    pickProxy();
  });

  renderer.domElement.addEventListener('pointerdown', (e) => {
    // PC 模式的 pointerup 不走 downPos 距离门(窗口拖动位移大),但也要记录起点
    mgr.downPos = [e.clientX, e.clientY];
    if (pcMode) {
      const r = renderer.domElement.getBoundingClientRect();
      mgr.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      mgr.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      /* T14 顺序很重要:指点杆扎在键缝里,射线同时打到它后面的键帽(实测
       * tp-cap d=7.34 / key d=7.38)。必须先判杆和三键,否则按杆=打字。 */
      const tp = tpPick();
      if (tp && tp.kind === 'cap') { pcStick = { x: e.clientX, y: e.clientY }; return; }
      if (tp && tp.kind === 'btn') {
        if (tp.btn === 'M') pcScrollBtn = { y: e.clientY };
        else pcBtn = tp.btn;
        return;
      }
      // 电脑模式下 3D 键盘仍可敲击输入(与真实笔记本一致)
      const keys = mgr.currentGroup && mgr.currentGroup.userData.keys;
      if (keys && keys.length && keysPickable()) {
        mgr.raycaster.setFromCamera(mgr.pointer, camera);
        const kh = mgr.raycaster.intersectObjects(keys, false)[0];
        if (kh) { pressKey(kh.object, kh.instanceId); return; }
      }
      // 屏幕直按:命中标题栏则开始窗口拖动
      const uvDown = pcScreenUV();
      if (uvDown) {
        if (LX.osDown) LX.osDown(uvDown.x, uvDown.y);
        return;
      }
      const pad = pcPadHit();
      pcPad = pad;
      return; // 其余点击交给 pointerup(屏幕绝对 / 触控板原位点击)
    }
    mgr.downOnKey = false;
    if (mgr.transitioning) return;
    // 命中键帽 → 按压反馈
    const keys = mgr.currentGroup && mgr.currentGroup.userData.keys;
    if (keys && keys.length && keysPickable()) {
      const r = renderer.domElement.getBoundingClientRect();
      mgr.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      mgr.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      mgr.raycaster.setFromCamera(mgr.pointer, camera);
      const keyHit = mgr.raycaster.intersectObjects(keys, false)[0];
      if (keyHit) {
        mgr.downOnKey = true;
        pressKey(keyHit.object, keyHit.instanceId);
      }
    }
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    // PC 模式优先:窗口拖动位移可以很大,不能被下方 5px 拖拽阈值拦截
    if (pcMode) {
      // T14:指点杆/三键先结算(杆不成点击,中键不点击,右键出菜单)
      if (pcStick) { pcStick = null; mgr.downPos = null; return; }
      if (pcScrollBtn) { pcScrollBtn = null; mgr.downPos = null; return; }
      if (pcBtn) {
        const b = pcBtn; pcBtn = null; mgr.downPos = null;
        if (b === 'R') { if (LX.osRightHere) LX.osRightHere(); }
        else if (LX.osClickHere) LX.osClickHere();
        return;
      }
      const dropped = LX.osDrop ? LX.osDrop() : false;
      if (pcPad) {
        // 触控板:原地点击(拖动过则只落窗)
        pcPad = null;
        osUV = null;
        if (!dropped && LX.osClickHere) LX.osClickHere();
        mgr.downPos = null;
        return;
      }
      const uv = pcScreenUV(); // 屏幕直点保持绝对命中
      if (uv && !dropped && LX.osClick) LX.osClick(uv.x, uv.y);
      // 点在屏幕外(机身/桌面空处):若右键菜单还开着,这一下用来关菜单
      else if (!uv && LX.osMenu && LX.osMenu() && LX.osClickHere) LX.osClickHere();
      mgr.downPos = null;
      return;
    }
    if (!mgr.downPos) return;
    const dx = e.clientX - mgr.downPos[0];
    const dy = e.clientY - mgr.downPos[1];
    mgr.downPos = null;
    if (dx * dx + dy * dy > 25) return; // 拖拽不算点击
    if (mgr.downOnKey) {
      /* 键帽按住不放是"打字";快速双击键帽 = 进入键盘节点。
       * (键帽铺满整个键盘区域,单击进入会让打字全部变成导航) */
      const now = performance.now();
      if (mgr.lastKeyUp && now - mgr.lastKeyUp < 650) {
        const kbProxy = mgr.proxies.find((p) => p.userData.childNode && p.userData.childNode.id === 'keyboard');
        mgr.lastKeyUp = 0;
        if (kbProxy && kbProxy.visible) enterChild(kbProxy);
      } else {
        mgr.lastKeyUp = now;
      }
      return;
    }
    if (!mgr.hovered && !mgr.transitioning) {
      // 触屏点按没有 hover 过程:松开时按点按坐标补一次拾取(修手机点部件无反应)
      const r = renderer.domElement.getBoundingClientRect();
      mgr.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      mgr.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      pickProxy();
    }
    if (mgr.hovered && !mgr.transitioning) {
      // F2:第一次点击聚焦(相机缓动 + 其余件 0.12),再点同一个部件才下钻
      if (mgr.focused === mgr.hovered) enterChild(mgr.hovered);
      else focusPart(mgr.hovered);
    }
  });

  /* ----- 电脑模式(P 键:坐姿全景 —— 屏幕+键盘+触控板同框,键/触控板/屏幕都能操作) ----- */
  let pcMode = false, pcPending = false, pcSaved = null, osUV = null;
  const screenMeshOf = () => {
    const s = mgr.currentGroup && mgr.currentGroup.getObjectByName('screen');
    return s ? s.children[0] : null;
  };
  const touchpadMeshOf = () => {
    const grp = mgr.currentGroup && mgr.currentGroup.getObjectByName('touchpad');
    if (!grp) return null;
    let mesh = null;
    grp.traverse((o) => { if (!mesh && o.isMesh && o.userData.isHitbox !== true) mesh = o; });
    return mesh;
  };
  // 计算桌面坐标:屏幕直控(绝对命中);触控板走相对位移(E09)
  function pcScreenUV() {
    mgr.raycaster.setFromCamera(mgr.pointer, camera);
    const sm = screenMeshOf();
    if (sm) {
      const h = mgr.raycaster.intersectObject(sm, false)[0];
      if (h && h.uv) return { x: h.uv.x * 1024, y: (1 - h.uv.y) * 640 };
    }
    return null;
  }
  // E09:触控板 = 相对指针设备(真实笔记本交互):手指位移换算光标增量,
  // 抬起后光标停原位,再次落点从光标处继续,不把板面位置绝对映射到桌面。
  let pcPad = null; // 手指接触点(触控板归一化坐标),null = 无接触
  const PC_PAD_SPEED = 4.0; // 一整块板宽的滑动 ≈ 4 倍桌面宽(2.6 实测偏慢,用户反馈)
  function pcPadHit() {
    mgr.raycaster.setFromCamera(mgr.pointer, camera);
    const pm = touchpadMeshOf();
    if (!pm) return null;
    const h = mgr.raycaster.intersectObject(pm, false)[0];
    if (!h) return null;
    const bb = new THREE.Box3().setFromObject(pm);
    const nx = THREE.MathUtils.clamp((h.point.x - bb.min.x) / Math.max(bb.max.x - bb.min.x, 1e-6), 0, 1);
    const nz = THREE.MathUtils.clamp((h.point.z - bb.min.z) / Math.max(bb.max.z - bb.min.z, 1e-6), 0, 1);
    return { nx, nz };
  }
  /* T14:TrackPoint 输入 —— 帽 = 指点杆(相对位移),三键 = 左/中(滚动)/右(菜单)。
   * 真机上杆是压力传感器,这里用"按住帽拖动"等效:拖动像素 → 光标位移,
   * 拖出帽面也继续有效(否则 4.5mm 的帽拖不了几十像素)。 */
  const PC_STICK_GAIN = 2.2;
  let pcStick = null, pcBtn = null, pcScrollBtn = null;
  function tpPick() {
    const g = mgr.currentGroup && mgr.currentGroup.getObjectByName('trackpoint-part');
    if (!g) return null;
    const caps = [], btns = [];
    g.traverse((o) => {
      if (o.name === 'tp-cap' || o.name === 'tp-bezel') caps.push(o);
      else if (/^tp-btn-[LMR]$/.test(o.name)) btns.push(o);
    });
    mgr.raycaster.setFromCamera(mgr.pointer, camera);
    if (caps.length && mgr.raycaster.intersectObjects(caps, false)[0]) return { kind: 'cap' };
    if (btns.length) {
      const h = mgr.raycaster.intersectObjects(btns, true)[0];
      if (h) {
        let o = h.object;
        while (o && !/^tp-btn-[LMR]$/.test(o.name)) o = o.parent;
        if (o) return { kind: 'btn', btn: o.name.slice(-1) };
      }
    }
    return null;
  }
  // 验收探针:电脑模式当前"手指落在哪个设备上"(只读,不改状态)
  window.__pc = () => ({ mode: pcMode, stick: !!pcStick, pad: !!pcPad, btn: pcBtn, scroll: !!pcScrollBtn });
  function enterPC() {
    pcSaved = { pos: camera.position.clone(), tgt: controls.target.clone() };
    controls.enabled = false;
    // 坐姿全景:屏幕(可读)+ 键盘(可敲)+ 触控板(可划)全部在视野内;
    // 飞行 1.6s 与开盖动画重叠,落定时屏幕已立起,raycast 稳定。
    // D:fov 35 下同样的取景需要把机位沿同方向拉远 FOV_COMP 倍。
    const pcTarget = new THREE.Vector3(0, 0.62, 0.05);
    const pcPos = new THREE.Vector3(0, 2.5, 4.3).sub(pcTarget).multiplyScalar(FOV_COMP).add(pcTarget);
    flyCamera(pcPos, pcTarget, 1.6, LX.Ease.inOutCubic, () => {
      pcMode = true;
      document.body.classList.add('pc-mode'); // 隐藏全部 UI,只看模拟屏幕
      if (LX.osPC) LX.osPC(true); // 屏幕顶部绿色横幅自证:模式已激活
    });
  }
  LX.togglePC = () => {
    if (pcMode) {
      pcMode = false;
      pcPad = null;
      pcStick = null; pcBtn = null; pcScrollBtn = null;
      osUV = null;
      document.body.classList.remove('pc-mode');
      if (LX.osPC) LX.osPC(false);
      controls.enabled = true;
      flyCamera(pcSaved.pos, pcSaved.tgt, 1.0, LX.Ease.inOutCubic);
    } else if (mgr.stack.length > 1) {
      pcPending = true;
      LX.navigateTo('laptop'); // 在子节点按 P:先自动回到整机,再进入电脑模式
    } else {
      enterPC();
    }
  };

  /* ----- 学习站快捷键与导览/画质/截图 ----- */
  let tourOn = false, tourTimer = 0;
  function tourStep() {
    if (!tourOn) return;
    if (mgr.transitioning) { tourTimer = setTimeout(tourStep, 1200); return; }
    const node = mgr.stack[mgr.stack.length - 1];
    const visited = node._tourVisited || (node._tourVisited = new Set());
    const next = node.children.find((c) => !visited.has(c.id));
    if (next) {
      visited.add(next.id);
      const proxy = mgr.proxies.find((p) => p.userData.childNode === next);
      if (proxy) enterChild(proxy);
      tourTimer = setTimeout(tourStep, 7000);
    } else if (mgr.stack.length > 1) {
      goBack();
      tourTimer = setTimeout(tourStep, 4500);
    } else {
      node._tourVisited = new Set(); // 回到根:清空已访集,循环导览
      tourTimer = setTimeout(tourStep, 6000);
    }
  }
  LX.toggleTour = (on) => {
    tourOn = !!on;
    clearTimeout(tourTimer);
    if (tourOn) tourStep();
    const b = document.getElementById('tour-btn');
    if (b) b.textContent = tourOn ? '⏹ 停止导览' : '🎬 自动导览';
  };

  /* ----- Q1:画质/尺寸统一服务(core/quality.js) -----
   * 档位倍率统一计算(同设备单调)、手动/自动分离、唯一尺寸入口。
   * 移动端自动档上限 = 标准;URL ?q= 显式指定时走手动档不覆盖。 */
  LX.setQuality = (i) => {
    if (i === 'auto') LX.quality.setAuto();
    else LX.quality.set(i);
    return LX.quality.state;
  };
  const qState = () => LX.quality.state;

  /* ----- Q6:真实高分辨率导出(spec §11,C08/C09) -----
   * 按目标尺寸真实渲染一帧(临时 pixelRatio 1 + renderer/composer 整链放大),
   * 不是对当前画面插值放大;期间暂停自动画质采样,完成后无论成败都恢复
   * 原状态(LX.quality.applySize 是唯一恢复入口)。超硬件上限直接报错并
   * 建议较小档,不静默降级。当前导出为 WebGL 画面,不含 DOM UI。 */
  function exportShot(mode) {
    const post = window.__post;
    const sp = LX.quality.state;
    const cssAR = window.innerWidth / Math.max(window.innerHeight, 1);
    let tw, th, switchAR = false;
    if (mode === '4k169') { tw = 3840; th = 2160; switchAR = true; }
    else if (mode === '4knative') {
      if (cssAR >= 1) { tw = 3840; th = Math.round(3840 / cssAR); }
      else { th = 3840; tw = Math.round(3840 * cssAR); }
    } else { // 当前尺寸:按生效倍率实际缓冲
      tw = sp.bufW; th = sp.bufH;
    }
    const maxDim = Math.min(renderer.capabilities.maxTextureSize || 4096, renderer.capabilities.maxRenderbufferSize || 4096);
    if (Math.max(tw, th) > maxDim) {
      LX.ui.infoPanel.setHint(`⚠ 目标 ${tw}×${th} 超过硬件上限 ${maxDim},请选择较小尺寸`);
      return false;
    }
    const savedAspect = camera.aspect;
    LX.quality.setBusy(true);
    LX.ui.infoPanel.setHint(`⏳ 正在按 ${tw}×${th} 真实渲染导出…`);
    const restore = (err) => {
      if (switchAR) { camera.aspect = savedAspect; camera.updateProjectionMatrix(); }
      LX.quality.setBusy(false);
      LX.quality.applySize();
      if (err) {
        window.__errs = window.__errs || [];
        if (window.__errs.length < 20) window.__errs.push('EXPORT:' + err.toString().slice(0, 200));
        LX.ui.infoPanel.setHint('⚠ 导出失败已恢复原状态,可尝试较小尺寸');
      } else {
        LX.ui.infoPanel.setHint('');
      }
    };
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(tw, th, false); // 不改 CSS 尺寸,页面布局不动
      if (post && post.setSize) post.setSize(tw, th);
      if (switchAR) { camera.aspect = tw / th; camera.updateProjectionMatrix(); }
      // Q6:导出前按目标分辨率预载桌面纹理(跳过回差)
      if (LX.adaptScreen) { try { LX.adaptScreen(camera, renderer, 3072, true); } catch (e) {} }
      renderer.info.reset();
      if (post && post.render) post.render(); else renderer.render(scene, camera);
      renderer.domElement.toBlob((blob) => {
        if (!blob) { restore(new Error('toBlob 返回空')); return; }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `laptop-explorer-${tw}x${th}-${Date.now()}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        restore();
      }, 'image/png');
    } catch (e) {
      restore(e);
      return false;
    }
    return true;
  }
  LX.screenshot = (mode) => exportShot(mode);

  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT') return;
    // WASD/QE 平移视角(相机坐标系;电脑模式下这些键交给打字)
    const k = e.key.toLowerCase();
    if (!pcMode && ['w', 'a', 's', 'd', 'q', 'e'].includes(k)) {
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
      fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      const mv = new THREE.Vector3();
      if (k === 'w') mv.add(fwd);
      if (k === 's') mv.sub(fwd);
      if (k === 'a') mv.add(right);
      if (k === 'd') mv.sub(right);
      if (k === 'e') mv.y += 1;
      if (k === 'q') mv.y -= 1;
      const dist = camera.position.distanceTo(controls.target);
      mv.normalize().multiplyScalar(Math.max(dist * 0.12, 0.05));
      camera.position.add(mv);
      controls.target.add(mv);
      return;
    }
    if (pcMode) {
      // 电脑模式:真实键盘直接输入模拟电脑
      if (e.key === 'Escape') { LX.togglePC(); return; }
      if (e.key === 'Backspace') LX.onKeyPress('back');
      else if (e.key === 'Enter') LX.onKeyPress('enter');
      else if (e.key === ' ') LX.onKeyPress('space');
      else if (e.key.length === 1) LX.onKeyPress(e.key.toLowerCase());
      return;
    }
    if (e.key === 'p' || e.key === 'P') { LX.togglePC(); return; }
    // U16:合盖/开盖(合盖=睡眠,屏幕淡出;开盖=唤醒)
    if (e.key === 'l' || e.key === 'L') {
      const cur = mgr.stack[mgr.stack.length - 1];
      if (cur && cur.id === 'laptop' && LX.toggleLid) {
        const open = LX.toggleLid();
        LX.ui.infoPanel.setHint(open ? '开盖 → 唤醒:屏幕点亮、摄像头灯亮' : '合盖 → 睡眠:再按 L 开盖唤醒');
      } else {
        LX.ui.infoPanel.setHint('合盖演示只在整机页可用(回到「笔记本电脑」按 L)');
      }
      return;
    }
    if (e.key === 'i' || e.key === 'I') { LX.toggleIsolate(); return; }
    // F3:X 切换爆炸视图(E 已被 WASD/QE 平移占用)
    if (e.key === 'x' || e.key === 'X') { LX.toggleExplode(); return; }
    if (e.key === 'Escape') {
      // G1:帮助面板优先关闭(否则 ESC 会直接退层级)
      const hmEsc = document.getElementById('help-modal');
      if (hmEsc && hmEsc.classList.contains('open')) { toggleHelp(false); return; }
      // F:隔离 > 聚焦 > 返回上级,逐级退出
      if (mgr.isolated) { LX.toggleIsolate(); return; }
      if (mgr.focused) { clearFocus(true); return; }
      if (tourOn) LX.toggleTour(false);
      mgr.followObj = null;
      goBack();
      return;
    }
    // G1:? / H 打开帮助
    if (e.key === '?' || e.key === 'h' || e.key === 'H') {
      toggleHelp();
      return;
    }
    // D 摄影:1~4 切换镜头预设(正面 / 45° / 俯视 / 特写)
    const viewKey = { '1': 'front', '2': 'hero', '3': 'top', '4': 'close' }[e.key];
    if (viewKey) { LX.viewPreset(viewKey); return; }
    if (mgr.transitioning) return;
    const node = mgr.stack[mgr.stack.length - 1];
    const parent = mgr.stack[mgr.stack.length - 2];
    if (e.key === 'ArrowUp' && mgr.stack.length > 1) { goBack(); return; }
    if (e.key === 'ArrowDown' && node.children.length && mgr.proxies.length) {
      enterChild(mgr.proxies[0]);
      return;
    }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && parent) {
      // E05 修复:同级导航按场景树父节点的孩子序列切换,直达目标节点。
      // 旧实现在"当前节点的子代理"里找同级节点(永远找不到 → 按键无效)
      const idx = parent.children.indexOf(node);
      const n = parent.children.length;
      const next = parent.children[(idx + (e.key === 'ArrowRight' ? 1 : n - 1)) % n];
      if (next && next.id !== node.id) LX.navigateTo(next.id);
    }
  });

  window.addEventListener('resize', () => {
    // Q1:尺寸更新全部走唯一服务(renderer/composer/内部目标/FXAA/相机 aspect)
    LX.quality.applySize();
  });
  // Q1:容器尺寸变化(面板改布局/旋转)也走唯一服务;RO 回调幂等
  if (window.ResizeObserver && container) {
    new ResizeObserver(() => LX.quality.applySize()).observe(container);
  }

  /* ----- 主循环 ----- */
  function animate() {
    requestAnimationFrame(animate);
    /* 过渡用的是"墙钟"时间:旧实现把帧间隔钳到 0.25s,低帧率环境(软件渲染 /
     * headless 审阅 / 老机器)下 1.9s 的下钻流程要跑 5s 以上,期间输入全被锁,
     * 看起来就是"点了没反应"。这里单独给补间一个更宽的钳制(0.6s)。 */
    const tweenDt = Math.min(mgr.clock.getDelta(), 0.6);
    const rawDt = Math.min(tweenDt, 0.25);
    const dt = Math.min(rawDt, 0.05); // 逐帧逻辑钳制,防止切后台跳变
    const t = mgr.clock.elapsedTime;

    // 旋转看门狗:非过渡状态下 OrbitControls 被禁超过 2 秒(异常路径漏恢复)
    // → 自动重新启用,杜绝"没办法 360° 旋转"的永久锁死(PC 模式除外)
    if (!mgr.transitioning && !pcMode) {
      if (controls.enabled) { ctrlLockTime = 0; }
      else {
        ctrlLockTime += tweenDt;
        if (ctrlLockTime > 2) { controls.enabled = true; ctrlLockTime = 0; }
      }
    }

    // 相机投影自愈:aspect 被任何外部代码破坏(null/非有限)时每帧自动恢复
    if (!isFinite(camera.aspect) || camera.aspect === null || camera.aspect <= 0) {
      camera.aspect = Math.max(window.innerWidth, 1) / Math.max(window.innerHeight, 1);
      camera.updateProjectionMatrix();
    }

    updateTweens(tweenDt); // 补间按墙钟时间推进,面板掉帧时过渡也能按时结束

    // 过渡看门狗:补间已全部结束却仍停在"过渡中"(异常路径漏收尾)→ 强制解锁交互
    if (mgr.transitioning && tweens.length === 0) {
      mgr.txIdle = (mgr.txIdle || 0) + rawDt;
      if (mgr.txIdle > 0.8) { mgr.txIdle = 0; endTransition(); }
    } else {
      mgr.txIdle = 0;
    }

    // 运行错误角标:任何被捕获的异常都在提示栏红字显示,便于立刻发现
    if ((mgr.errTick = (mgr.errTick || 0) + 1) % 60 === 0) {
      const n = (window.__errs && window.__errs.length) || 0;
      const he = document.getElementById('hint-err');
      if (he) {
        he.textContent = mgr.contextLost
          ? ' · ⚠ GPU 上下文丢失,正在尝试恢复…'
          : (n ? ` · ⚠ 运行异常×${n}(控制台可见)` : '');
      }
    }

    // 跟随镜头:视角目标平滑追踪活跃数据胶囊
    updateFollow(rawDt);
    updateExplode(dt);
    mgr.state = currentState();
    syncURLThrottled(rawDt);

    // M1:统一设备状态按固定步长推进(负载→风扇惯性 / 电量积分)。
    // 与渲染帧率解耦:掉帧时模拟结果不变;节点切换销毁模型也不影响状态。
    if (LX.deviceState) {
      try { LX.deviceState.step(dt); }
      catch (e) {
        window.__errs = window.__errs || [];
        if (window.__errs.length < 20) window.__errs.push('DS:' + ((e && e.message) || e).toString().slice(0, 160));
      }
    }

    // 当前节点:tick(模型内部入场动画,按墙钟推进)+ simulate(节点级逻辑,钳制 dt)
    const node = mgr.stack[mgr.stack.length - 1];
    if (mgr.currentGroup) {
      mgr.modelTime += rawDt;
      try {
        if (mgr.currentGroup.userData.tick) mgr.currentGroup.userData.tick(rawDt, mgr.modelTime);
        if (node.simulate) node.simulate(dt, mgr.currentGroup);
      } catch (e) {
        window.__errs = window.__errs || [];
        if (window.__errs.length < 20) window.__errs.push('TICK:' + ((e && e.message) || e).toString().slice(0, 200));
      }
      // Q3:桌面纹理按屏幕投影选级(整机节点与电脑模式;0.35s 节流自带回差)
      if (LX.adaptScreen && (pcMode || node.id === 'laptop')) {
        mgr.adaptT = (mgr.adaptT || 0) + rawDt;
        if (mgr.adaptT >= 0.35) {
          mgr.adaptT = 0;
          try { LX.adaptScreen(camera, renderer, isSmallDevice() ? 2048 : 3072); }
          catch (e) { /* 投影失败不阻塞渲染 */ }
        }
      }
    }

    // 发光球入口呼吸(部件入口无此效果)
    for (const p of mgr.proxies) {
      if (p.userData.isMarker) continue;
      const u = p.userData;
      u.hoverAmt += ((mgr.hovered === p ? 1 : 0) - u.hoverAmt) * Math.min(dt * 10, 1);
      const pulse = 1 + Math.sin(t * 2.5) * 0.06;
      p.scale.setScalar(pulse * (1 + u.hoverAmt * 0.35));
      u.core.material.opacity = 0.22 + u.hoverAmt * 0.3;
    }
    // Q1:自动画质策略(预热/回差/冷却,后台与过渡不采样)在服务内实现;
    // 手动档绝不静默变更(E03 修复:旧启动 FPS 判定直接改 DPR 不同步标签)
    // 喂墙钟 dt:旧代码喂钳制后的 rawDt,低帧率下算出来的 fps 恒在 4 左右,
    // 自动降档永远不触发,弱显卡/软件渲染上会一直卡在"高清"档。
    LX.quality.frame(tweenDt, { transitioning: mgr.transitioning });

    // R2(C05):整机开盖动画完成后按安全区 + 开盖姿态包围盒重新取景一次
    // (启动取景时模型还是合盖姿态,开盖后屏幕会顶出画面);用户手动交互过则不打扰
    if (node === SCENE_TREE && !pcMode && !mgr.transitioning && mgr.modelTime > 2.3 && !urlHadCamera &&
        mgr.currentGroup && mgr.currentGroup !== bootReframedFor && !userTouched) {
      bootReframedFor = mgr.currentGroup;
      const bb = meshBounds(mgr.currentGroup);
      if (LX.lighting.fitShadow) { try { LX.lighting.fitShadow(bb); } catch (e) { /* 忽略 */ } }
      const f = framingFor(SCENE_TREE, null, bb);
      flyCamera(f.pos, f.target, 0.9, LX.Ease.inOutCubic);
    }
    if (!mgr.transitioning && !mgr.contextLost) pickProxy();

    // GPU 上下文丢失期间不渲染(否则每次 render 都会刷警告、白烧 CPU),只保留状态机
    if (!mgr.contextLost) {
      controls.update();
      renderer.info.reset(); // 整帧统计:composer 一帧内会 render 多次
      post.render();
      sampleStats(node, rawDt);
    }
  }

  /* ----- 性能基线探针(阶段 0):只写控制台与 window.__stats,不动 UI ----- */
  let statsFrames = 0, statsTime = 0, statsCalls = 0, statsTris = 0;
  function sampleStats(node, dt) {
    statsCalls = renderer.info.render.calls;
    statsTris = renderer.info.render.triangles;
    statsFrames += 1;
    statsTime += dt;
    if (statsTime < 2) return;
    window.__stats = {
      node: node.id,
      fps: Math.round((statsFrames / statsTime) * 10) / 10,
      calls: statsCalls,
      triangles: statsTris,
      dpr: renderer.getPixelRatio(),
      post: LX.flags.postprocessing,
    };
    console.debug('[LX stats]', window.__stats);
    statsFrames = 0;
    statsTime = 0;
  }

  /* ----- G1:URL 状态(节点 / 镜头 / 爆炸 / 画质) ----- */
  let urlTimer = 0, urlSig = '';
  function currentURLSignature() {
    const node = mgr.stack[mgr.stack.length - 1];
    const qs = qState();
    return [
      node.id,
      camera.position.x.toFixed(1), camera.position.y.toFixed(1), camera.position.z.toFixed(1),
      controls.target.x.toFixed(1), controls.target.y.toFixed(1), controls.target.z.toFixed(1),
      explodeTarget.toFixed(2),
      qs.mode === 'auto' ? 'auto' : qs.tier,
    ].join('|');
  }
  function syncURL() {
    if (!window.history || !history.replaceState) return;
    const node = mgr.stack[mgr.stack.length - 1];
    const p = camera.position, t = controls.target;
    const q = new URLSearchParams();
    const fx = new URLSearchParams(location.search).get('fx');
    if (fx) q.set('fx', fx); // 保留用户的后期开关
    if (PICK_DEBUG) q.set('pick', '1'); // 保留调试拾取开关,刷新后仍可继续用
    q.set('n', node.id);
    q.set('c', [p.x, p.y, p.z].map((v) => v.toFixed(2)).join(','));
    q.set('t', [t.x, t.y, t.z].map((v) => v.toFixed(2)).join(','));
    // G2:爆炸程度写具体值(0.30 / 1),分享链接能还原到同一程度
    if (explodeTarget > 0.001) q.set('x', explodeTarget.toFixed(2));
    // Q1:自动模式不写 q(重载后保持自动);手动档写入具体档位
    const qs = qState();
    if (qs.mode === 'manual') q.set('q', String(qs.tier));
    history.replaceState(null, '', location.pathname + '?' + q.toString());
  }
  function syncURLThrottled(dt) {
    urlTimer += dt;
    if (urlTimer < 1) return;
    urlTimer = 0;
    const sig = currentURLSignature();
    if (sig === urlSig) return;
    urlSig = sig;
    syncURL();
  }

  /** 刷新后从 URL 恢复节点 / 爆炸 / 镜头 / 画质 */
  function restoreFromURL() {
    const sp = new URLSearchParams(location.search);
    if (sp.get('q') === 'auto') LX.setQuality('auto');
    else {
      const qi = parseInt(sp.get('q'), 10);
      if (Number.isFinite(qi)) LX.setQuality(qi); // URL 显式指定 → 手动档,自动策略不覆盖(G1)
    }
    // R2:URL 显式带相机(c/t)= 分享的构图,开盖后自动重取景不得覆盖
    const cArr = (sp.get('c') || '').split(',').map(Number);
    if (cArr.length === 3 && cArr.every(Number.isFinite)) urlHadCamera = true;
    const n = sp.get('n');
    if (n && n !== 'laptop' && findPath(n)) LX.navigateTo(n);
    const xv = parseFloat(sp.get('x'));
    if (Number.isFinite(xv) && xv > 0.001 && mgr.currentGroup && mgr.currentGroup.userData.setExplode) {
      explodeTarget = Math.min(xv, 1);
      explodeK = explodeTarget;
      explodeV = 0;
      mgr.currentGroup.userData.setExplode(explodeK);
      syncModeButtons();
    }
    const c = (sp.get('c') || '').split(',').map(Number);
    const t = (sp.get('t') || '').split(',').map(Number);
    if (c.length === 3 && c.every(Number.isFinite)) {
      camera.position.set(c[0], c[1], c[2]);
      if (t.length === 3 && t.every(Number.isFinite)) controls.target.set(t[0], t[1], t[2]);
      controls.update();
    }
    syncURL();
  }

  /* ----- G1:帮助面板 ----- */
  function toggleHelp(on) {
    const hm = document.getElementById('help-modal');
    if (!hm) return false;
    const next = typeof on === 'boolean' ? on : !hm.classList.contains('open');
    hm.classList.toggle('open', next);
    return next;
  }

  /** G1:一键重置 —— 回整机默认取景,清除聚焦/隔离/爆炸 */
  LX.resetView = () => {
    if (mgr.transitioning) return;
    mgr.isolated = null;
    mgr.focused = null;
    clearDim();
    explodeTarget = 0; explodeK = 0; explodeV = 0;
    const g = mgr.currentGroup;
    if (g && g.userData.setExplode) g.userData.setExplode(0);
    if (mgr.stack.length > 1) {
      LX.navigateTo('laptop');
    } else {
      const f = framingFor(SCENE_TREE, null, meshBounds(mgr.currentGroup));
      flyCamera(f.pos, f.target, 0.9, LX.Ease.inOutCubic);
    }
    syncModeButtons();
    syncURL();
  };

  /* ----- 启动 ----- */
  mgr.currentGroup = buildNode(SCENE_TREE);
  { // R2:模型构建后按安全区 + 包围盒重新取景(覆盖第 94 行的粗取景)
    const f = framingFor(SCENE_TREE, null, meshBounds(mgr.currentGroup));
    camera.position.copy(f.pos);
    controls.target.copy(f.target);
    controls.update();
  }
  buildProxies(SCENE_TREE);
  renderBreadcrumb();
  renderPanel(SCENE_TREE);
  refreshGrid();
  animate();

  // 跟随镜头 API(流水线等节点驱动)
  LX.follow = {
    set(obj) { mgr.followObj = obj; },
    clear() { mgr.followObj = null; },
  };

  // 顶栏按钮接线
  const tb = document.getElementById('tour-btn');
  if (tb) tb.addEventListener('click', () => LX.toggleTour(!tourOn));
  const nb = document.getElementById('nav-btn');
  if (nb) nb.addEventListener('click', () => {
    const p = document.getElementById('nav-panel');
    const on = p.style.display !== 'block';
    p.style.display = on ? 'block' : 'none';
    nb.textContent = on ? '✕ 关闭导航' : '☰ 模块导航';
  });
  const qb = document.getElementById('quality-btn');
  if (qb) qb.addEventListener('click', () => LX.quality.cycle());
  const sb = document.getElementById('shot-btn');
  const shotMenu = document.getElementById('shot-menu');
  if (sb && shotMenu) {
    sb.addEventListener('click', () => {
      shotMenu.style.display = shotMenu.style.display === 'flex' ? 'none' : 'flex';
    });
    shotMenu.querySelectorAll('.shot-opt').forEach((b) => {
      b.addEventListener('click', () => {
        shotMenu.style.display = 'none';
        LX.screenshot(b.dataset.mode);
      });
    });
    document.addEventListener('pointerdown', (e) => {
      if (!shotMenu.contains(e.target) && e.target !== sb) shotMenu.style.display = 'none';
    });
  } else if (sb) {
    sb.addEventListener('click', () => LX.screenshot('current'));
  }
  const pcb = document.getElementById('pc-btn');
  if (pcb) pcb.addEventListener('click', () => LX.togglePC());

  /* ----- 模式按钮(隔离 / 爆炸) ----- */
  function syncModeButtons() {
    const ib = document.getElementById('isolate-btn');
    if (ib) ib.classList.toggle('active', !!mgr.isolated);
    const eb = document.getElementById('explode-btn');
    if (eb) eb.classList.toggle('active', explodeTarget > 0.5);
    const es = explodeSliderEl();
    if (es) {
      const g = mgr.currentGroup;
      es.disabled = !(g && g.userData.setExplode);
      if (!es.disabled && document.activeElement !== es) es.value = String(Math.round(explodeK * 100));
    }
  }

  // D 摄影:镜头预设按钮
  document.querySelectorAll('#view-strip button[data-view]').forEach((b) => {
    b.addEventListener('click', () => LX.viewPreset(b.dataset.view));
  });
  const isoBtn = document.getElementById('isolate-btn');
  if (isoBtn) isoBtn.addEventListener('click', () => { LX.toggleIsolate(); syncModeButtons(); });
  const expBtn = document.getElementById('explode-btn');
  if (expBtn) expBtn.addEventListener('click', () => { LX.toggleExplode(); syncModeButtons(); });
  const expSlider = document.getElementById('explode-slider');
  if (expSlider) expSlider.addEventListener('input', () => LX.setExplode(Number(expSlider.value) / 100));

  /* ----- G1:重置 / 帮助 / 搜索 ----- */
  const resetBtn = document.getElementById('reset-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => LX.resetView());
  const helpBtn = document.getElementById('help-btn');
  if (helpBtn) helpBtn.addEventListener('click', () => toggleHelp(true));
  const helpClose = document.getElementById('help-close');
  if (helpClose) helpClose.addEventListener('click', () => toggleHelp(false));
  // F4:光照环境切换(产品摄影 studio ↔ 中性检查 neutral;保留节点与相机状态)
  const envBtn = document.getElementById('env-btn');
  if (envBtn) {
    const cur = LX.lighting && LX.lighting.envName === 'neutral' ? 'neutral' : 'studio';
    envBtn.textContent = cur === 'neutral' ? '🌗 检查环境' : '🌗 摄影环境';
    envBtn.addEventListener('click', () => {
      const u = new URL(location.href);
      const next = (LX.lighting && LX.lighting.envName === 'neutral') ? '' : 'neutral';
      if (next) u.searchParams.set('env', next); else u.searchParams.delete('env');
      location.href = u.toString(); // 整页重载以重建 PMREM 环境
    });
  }
  const helpModal = document.getElementById('help-modal');
  if (helpModal) helpModal.addEventListener('click', (e) => { if (e.target === helpModal) toggleHelp(false); });
  const navSearch = document.getElementById('nav-search');
  if (navSearch) navSearch.addEventListener('input', () => {
    navQuery = navSearch.value.trim().toLowerCase();
    applyNavFilter();
  });

  // 移动端适配:触屏/小屏自动档上限=标准(能力预算另建,spec 4.2),并切换底部提示条
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (isTouch || window.innerWidth < 720) {
    const ht = document.getElementById('hint-touch');
    const hb = document.getElementById('hint-bar');
    if (ht) ht.style.display = 'block';
    if (hb) hb.style.display = 'none';
  }

  /* ----- 全局异常兜底(U24 资源/运行失败面) -----
   * 约定:任何异常都要能在 window.__errs 与提示栏红字里看到,
   * 否则"视觉正常但交互坏了"只能靠人肉发现(见项目验收约定)。 */
  window.addEventListener('error', (e) => {
    window.__errs = window.__errs || [];
    if (window.__errs.length < 20) {
      window.__errs.push('WINDOW:' + String((e.message || 'error')).slice(0, 200));
    }
  });
  window.addEventListener('unhandledrejection', (e) => {
    window.__errs = window.__errs || [];
    const m = (e.reason && (e.reason.message || e.reason)) || 'unhandledrejection';
    if (window.__errs.length < 20) window.__errs.push('PROMISE:' + String(m).slice(0, 200));
  });

  /* ----- WebGL 上下文丢失/恢复(U24 降级) -----
   * 旧实现完全不处理:GPU 重置、驱动挂起、显存不足时 canvas 会永久黑屏,
   * 而 UI 还在、还能点,读作"页面卡死"。现在:让浏览器允许 restore,
   * 期间暂停渲染并在提示栏明说,恢复后重建尺寸并继续。 */
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();               // 不 preventDefault 就永远不会 restore
    mgr.contextLost = true;
    window.__errs = window.__errs || [];
    if (window.__errs.length < 20) window.__errs.push('GL:contextlost');
    const he = document.getElementById('hint-err');
    if (he) he.textContent = ' · ⚠ GPU 上下文丢失,正在尝试恢复…';
  }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    mgr.contextLost = false;
    try { LX.quality.applySize(); } catch (err) { /* 尺寸自愈失败不阻塞恢复 */ }
    const he = document.getElementById('hint-err');
    if (he) he.textContent = '';
  }, false);

  // 调试出口(控制台可用)
  window.__post = post;   // 后处理链引用(离屏验收/调试用)
  window.__mgr = mgr;
  window.__cam = camera;
  window.__controls = controls;
  window.__animate = animate; // 供测试钩子在 RAF 被宿主节流时手动泵帧

  // G1:URL 恢复放在初始化最后 —— 必须在“小屏自动降档”之后,
  // 否则 q 参数会被无条件覆盖成低画质
  restoreFromURL();
})();
