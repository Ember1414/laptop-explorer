/* ============================================================
 * core/deviceState.js — M1:统一设备状态 + 固定步长模拟时钟
 *
 * 职责(UPGRADE_PLAN §5):
 *  - 把"这台电脑的运行状态"(负载 / 风扇转速 / 电量 / 充放电方向 /
 *    刷新率)从各模型的闭包里搬出来,集中为单例。
 *  - 导航切换节点销毁/重建模型时状态不丢失;再次进入节点从当前
 *    状态恢复表现(风扇不会掉回怠速、电量不会回满)。
 *  - 模拟按固定步长(30Hz)推进,与渲染帧率解耦:掉帧不改模拟
 *    结果,低帧率下风扇惯性/电量积分仍稳定。
 *
 * 约定:
 *  - 模拟计算不依赖 DOM / 相机 / 几何;模型 tick 只读取状态做表现。
 *  - 连续量(扇叶角速度、SOC)由 simStep 静默积分,不触发订阅;
 *    只有 UI 发起的 set() 才通知订阅者(用于控件回写)。
 *  - 教学时间尺度:SOC 积分速率做了放大,1~2 分钟可见明显变化。
 * ============================================================ */
window.LX = window.LX || {};

(function () {
  const STEP = 1 / 30;          // 固定模拟步长 30Hz
  const MAX_CATCHUP = 6;        // 单帧最多补 6 步,掉帧过久直接丢弃积压

  const OMEGA_MIN = 5;          // 风扇怠速角速度 rad/s(与 cooling.js 原值一致)
  const OMEGA_MAX = 34;         // 满负载角速度(视觉动画速度,≈325RPM 档)

  const DEFAULTS = {
    cpuLoad: 0.35,        // 0..1 综合负载(散热节点滑块写入,后续热模型复用)
    fanOmega: 6,          // 风扇角速度 rad/s(带惯性趋近目标)
    batteryMode: 'charge',// charge | discharge(电池卷芯节点按钮写入)
    batterySOC: 0.72,     // 0..1 电量(充电上行 / 放电随负载)
    displayHz: 60,        // 显示刷新率(display/screen 节点按钮写入)
  };
  const state = Object.assign({}, DEFAULTS);

  const subs = [];

  function notify(key) {
    for (const f of subs) {
      try { f(key, state); }
      catch (e) {
        window.__errs = window.__errs || [];
        if (window.__errs.length < 20) window.__errs.push('DS-SUB:' + ((e && e.message) || e).toString().slice(0, 160));
      }
    }
  }

  /** UI 发起的状态写入:写入 + 通知订阅者 */
  function set(key, value) {
    if (!(key in state)) return;
    state[key] = value;
    notify(key);
  }

  function get(key) { return state[key]; }

  /** 订阅状态变化(UI 控件回写);返回退订函数 */
  function subscribe(fn) {
    subs.push(fn);
    return function () { const i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); };
  }

  /** 风扇转速(视觉档位换算,供状态栏显示) */
  function fanRpm() { return Math.round(state.fanOmega / (2 * Math.PI) * 60); }

  /* ----- 单个固定步长的模拟推进 ----- */
  function simStep(h) {
    // 风扇惯性:目标角速度随负载,一阶趋近(与原 cooling 逻辑一致)
    const target = OMEGA_MIN + state.cpuLoad * (OMEGA_MAX - OMEGA_MIN);
    state.fanOmega += (target - state.fanOmega) * Math.min(h * 0.9, 1);

    // 电量积分(教学时间尺度):充电恒速上行;放电速率随负载
    if (state.batteryMode === 'charge') {
      state.batterySOC = Math.min(1, state.batterySOC + h * 0.008);
    } else {
      state.batterySOC = Math.max(0.05, state.batterySOC - h * (0.002 + state.cpuLoad * 0.012));
    }
  }

  /** 每帧调用:按固定步长推进模拟(dt 为钳制后的帧时长,秒) */
  let acc = 0;
  function step(dt) {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < MAX_CATCHUP) { acc -= STEP; n++; simStep(STEP); }
    if (n === MAX_CATCHUP) acc = 0; // 积压过多:丢弃,避免追帧螺旋
  }

  /** 实验重置:恢复默认状态与确定性起点(与"↺ 视角重置"是两件事,不互相覆盖) */
  function reset() {
    Object.keys(DEFAULTS).forEach((k) => { state[k] = DEFAULTS[k]; });
    acc = 0;
    notify('reset');
  }

  LX.deviceState = { state, get, set, subscribe, step, reset, fanRpm };
})();
