/* ============================================================
 * core/easing.js — 缓动函数库
 * 所有动画统一从这里取缓动,保证运动"有物理感"(QUALITY_BASELINE 三.9)
 * ============================================================ */
window.LX = window.LX || {};

LX.Ease = {
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  outQuint: (t) => 1 - Math.pow(1 - t, 5),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  /* 回弹:超过 1 再回落,用于键帽释放、盖子落位这类"有弹性"的动作 */
  outBack: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  /* 轻弹性:振幅更大但衰减快,用于拆装件落位 */
  outElastic: (t) => {
    if (t === 0 || t === 1) return t;
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  },
};
