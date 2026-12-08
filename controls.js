/* ============================================================
 * controls.js — OrbitControls 封装
 * 全层级共用同一个实例(需求 3):阻尼旋转 + 滚轮缩放,
 * 过渡期间由 sceneManager 切换 enabled。
 * ============================================================ */
window.LX = window.LX || {};

LX.createControls = function (camera, domElement) {
  const controls = new THREE.OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  // D 摄影:0.05 会把镜头推进零件内部(近裁剪面 0.01 下直接穿模);
  // 0.15 仍能贴近特写,但不会再穿进壳体
  controls.minDistance = 0.15;
  controls.maxDistance = 60;
  // D 摄影:禁止转到地面以下(旧角度无限制,往下拖能看到模型“穿底”)
  controls.minPolarAngle = 0.05;
  // 允许翻到地平线以下看 D 壳底面(用户反馈:旋转看不到底部)。
  // 地面接影平面为正面单面材质,仰视时背面剔除不遮挡;
  // 保留 0.93π 上限避免万向锁与翻滚歧义。
  controls.maxPolarAngle = Math.PI * 0.93;
  // 平移:右键拖拽 / 双指触屏(WASD 键盘平移在场景管理器中实现)
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.panSpeed = 0.9;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  return controls;
};
