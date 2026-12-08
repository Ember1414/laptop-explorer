/* ============================================================
 * core/lighting.js — 两套固定光照环境(F4) + 阴影/地面(统一设置)
 * ?env=studio(默认) 产品摄影环境:暗室 + 有形状的柔光箱,用于展示画面。
 * ?env=neutral     中性检查环境:均匀亮背景 + 顶光为主,用于验收
 *                  颜色/几何/间隙/材料响应(PHOTOREAL §8.1)。
 * 任何部件不得自带光照;两套环境参数固定,用于回归截图。
 * ============================================================ */
window.LX = window.LX || {};
LX.lighting = {};

// 当前环境名(URL 驱动,固定可选值)
LX.lighting.envName = (new URLSearchParams(window.location.search).get('env') === 'neutral')
  ? 'neutral' : 'studio';

/**
 * 程序化环境贴图(0 资产,不依赖外部 HDRI)。
 * studio:暗室 + 柔光箱形状(金属长条高光的来源);
 * neutral:均匀亮室(材料/颜色检查,反射无戏剧形状)。
 * @returns {THREE.Texture} PMREM 生成的环境贴图
 */
LX.lighting.buildStudioEnv = function () {
  const neutral = LX.lighting.envName === 'neutral';
  const env = new THREE.Scene();
  const geos = [];
  const mats = [];

  const panel = (w, h, pos, look, hex, intensity) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      // 颜色分量允许 >1:PMREM 阶段强制 NoToneMapping,这里就是 HDR 光源
      color: new THREE.Color(hex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(look[0], look[1], look[2]);
    env.add(mesh);
    geos.push(geo);
    mats.push(mat);
    return mesh;
  };

  if (neutral) {
    // 中性检查室:浅灰均匀墙 + 大顶光,无强方向性反射
    const roomGeo = new THREE.BoxGeometry(44, 26, 44);
    const roomMat = new THREE.MeshBasicMaterial({ color: 0x8a9099, side: THREE.BackSide });
    const room = new THREE.Mesh(roomGeo, roomMat);
    room.position.y = 8;
    env.add(room);
    geos.push(roomGeo);
    mats.push(roomMat);
    panel(40, 40, [0, 20, 0], [0, 0, 0], 0xffffff, 0.85);      // 大面积顶光
    panel(20, 12, [-18, 8, 0], [0, 1, 0], 0xffffff, 0.45);     // 均匀侧光
    panel(20, 12, [18, 8, 0], [0, 1, 0], 0xffffff, 0.45);
    panel(26, 26, [0, 0.2, 0], [0, 20, 0], 0x6d747d, 0.5);    // 灰地面
  } else {
    // 暗室:给金属一个可读的"暗底",避免反射成纯黑
    const roomGeo = new THREE.BoxGeometry(44, 26, 44);
    const roomMat = new THREE.MeshBasicMaterial({ color: 0x0b0f14, side: THREE.BackSide });
    const room = new THREE.Mesh(roomGeo, roomMat);
    room.position.y = 8;
    env.add(room);
    geos.push(roomGeo);
    mats.push(roomMat);

    // 顶部大气光(大面积、低强度):托住整体曝光,不产生硬高光
    panel(24, 24, [0, 20, 0], [0, 0, 0], 0xdfe9f5, 0.85);
    // 主柔光箱:左前上方长条(铝面上的长条高光就来自这里)
    panel(16, 7, [-16, 12, 9], [0, 1, 0], 0xffffff, 7.0);
    // 补光:右后方,偏冷,压死黑并给右侧一个次级高光
    panel(10, 8, [15, 6, -8], [0, 1, 0], 0xbcd4ff, 1.6);
    // 轮廓条:正后方窄长条,勾出机身边缘和转轴的金属感
    panel(22, 1.6, [0, 4.5, -18], [0, 1, 0], 0xdceaff, 6.0);
    // 地面弱反光:让机身底部不会反射成纯黑,也避免"悬空"
    // (用户反馈"底部太暗":地板亮度 0.5→0.8,底面反射随之提亮)
    panel(26, 26, [0, 0.2, 0], [0, 20, 0], 0x2a3440, 0.8);
  }

  const pmrem = new THREE.PMREMGenerator(LX.renderer);
  const target = pmrem.fromScene(env, LX.render.env.sigma);
  // 环境场景只用于采样一次,生成后立刻释放几何/材质与 PMREM 内部资源
  pmrem.dispose();
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  return target.texture;
};

/**
 * 搭建舞台光照。
 * @returns {object} { key, fill, rim } — 供后续阶段调节
 */
LX.lighting.setup = function (scene) {
  // 环境反射:程序化摄影棚 → PMREM;失败时回退到 RoomEnvironment(不阻断启动)
  try {
    scene.environment = LX.lighting.buildStudioEnv();
  } catch (e) {
    window.__errs = window.__errs || [];
    if (window.__errs.length < 20) window.__errs.push('ENV:' + ((e && e.message) || e).toString().slice(0, 160));
    const pmrem = new THREE.PMREMGenerator(LX.renderer);
    scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }

  // 半球环境光(很弱:环境反射已经提供底光,再加强会压平体积)
  // 用户反馈"底部太暗":地面色 0x20242b→0x454f5a,只提亮朝下的面
  // (顶面吃 sky 色不变,"上面的颜色刚好"保持原样)
  scene.add(new THREE.HemisphereLight(0xcdd9e5, 0x454f5a, 0.22));

  const neutral = LX.lighting.envName === 'neutral';

  // 主光:从后上方来,避免在 C 壳上形成直射镜头的镜面热点;带柔和阴影
  // 中性环境:主光改为正顶光(检查几何/间隙时阴影落在正下方,方向可预期)
  const key = new THREE.DirectionalLight(0xffffff, neutral ? 0.7 : 1.25);
  key.position.set(neutral ? 0.5 : 4.2, 9, neutral ? -1 : -5.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = key.shadow.camera.bottom = -6;
  key.shadow.camera.right = key.shadow.camera.top = 6;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  scene.add(key.target); // R3:阴影相机要能跟着目标走(近景按节点收紧)

  // 补光:暖色,压死黑阴影
  const fill = new THREE.DirectionalLight(0xfff4e0, neutral ? 0.3 : 0.42);
  fill.position.set(-6, 3, 8);
  scene.add(fill);

  // 轮廓光:冷蓝,勾边缘(低强度,避免掠射宽反射)
  const rim = new THREE.DirectionalLight(0x6ea8ff, neutral ? 0.25 : 0.4);
  rim.position.set(-9, 2.5, -3);
  scene.add(rim);

  /* R3:高位"造型光"(kicker)。原布光只有后上方主光 + 前左补光,键帽这种
   * 小尺度细节只剩一片均匀漫反射,看起来像贴图。加一盏从前右上方来的窄角度
   * 光,让每颗键帽的右侧壁吃高光、左侧壁落暗,键与键之间靠阴影分离。 */
  const kicker = new THREE.DirectionalLight(0xfff2e2, neutral ? 0.18 : 0.55);
  kicker.position.set(5.5, 6.5, 5.5);
  scene.add(kicker);

  // 底面反弹补光(R2,用户反馈"底部太暗"):从下方来的中性光,
  // 只命中朝下的面(顶面 dot≤0 完全不受影响,"上面的颜色刚好"不变);
  // 不投影,零额外阴影开销
  const bounce = new THREE.DirectionalLight(neutral ? 0xffffff : 0xdfe8f2, neutral ? 0.2 : 0.5);
  bounce.position.set(0.4, -4, 1.2);
  scene.add(bounce);

  // 接影地面(ShadowMaterial 只显示阴影;不再绘制参考网格,避免外围方框)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.ShadowMaterial({ opacity: 0.35 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.015;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  LX.lights = { key, fill, rim, kicker, bounce, hemi: null };

  /* R3:按当前节点包围盒收紧主光的阴影相机。
   * 原来固定 ±6、2048 贴图 → 每像素约 5.9mm,19mm 的键帽之间根本投不出阴影,
   * 键面只能靠贴图明暗区分(用户说的"像贴图")。收紧到部件尺度后,
   * 键盘节点约 1.8mm/像素,键缝里能落下真实接触阴影。 */
  LX.lighting.fitShadow = (box) => {
    if (!box || box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 0.25);
    key.target.position.copy(c);
    key.position.copy(c).add(new THREE.Vector3(4.2, 9, -5.4).normalize().multiplyScalar(r * 4.2));
    const s = r * 1.12;
    const cam = key.shadow.camera;
    cam.left = -s; cam.right = s; cam.top = s; cam.bottom = -s;
    cam.near = Math.max(r * 0.6, 0.05);
    cam.far = r * 12;
    cam.updateProjectionMatrix();
    // 偏移按尺度缩放:固定 0.02 在近景会漏光,在整机会产生浮影
    key.shadow.normalBias = Math.min(Math.max(r * 0.012, 0.0015), 0.02);
    key.shadow.bias = -0.0002;
  };
  return LX.lights;
};
