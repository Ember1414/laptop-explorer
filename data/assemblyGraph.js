/* ============================================================
 * data/assemblyGraph.js — 拆装流程装配图(F5)
 * 参考机型官方维修顺序(X1 Carbon Gen 11 自修指南结构):
 *   关机断电 → 底盖(5 防丢螺丝+后缘卡扣) → 断电池 → 散热模组 → M.2
 * 步骤线性推进;每步记录前置条件与要点,复原为逆序。
 * target 字段对应 buildInteriorModel 中的拆装句柄。
 * ============================================================ */
window.LX = window.LX || {};
LX.assemblyGraph = {
  device: 'Ember 14 (EM1401) · 参考 X1 Carbon Gen 11 (21HM)',
  // 与 models/interior 的 teardown 句柄一一对应,顺序即维修顺序
  order: ['cover', 'battery', 'cooling', 'ssd'],
  steps: {
    cover: {
      label: '取下底盖',
      detail: '机身底面朝上:拧出 5 颗防丢螺丝(防丢设计,螺丝旋出后仍留在盖上)→ 释放后缘一排卡扣 → 整块抬起。不可像铰链盖板一样翻开。',
    },
    battery: {
      label: '断开电池连接器',
      detail: '先断电再动手:垂直拔起电池插头,避免拆装后续部件时短路主板。复原为逆序:装回固态硬盘和散热模组之后,才插回电池连接器,最后合上底盖。',
      target: 'batteryplug',
      camera: { pos: [-1.2, 0.5, 0.7], tgt: [-0.35, 0.08, 0.05] },
    },
    cooling: {
      label: '拆散热模组',
      detail: '冷头四角螺丝按对角顺序拧松 → 双风扇+热管+鳍片是一个整体模组,沿后上方取出。前置:电池已断开。',
      target: 'cooling',
      camera: { pos: [0.4, 1.6, 1.2], tgt: [0, 0.35, -0.75] },
    },
    ssd: {
      label: '拆 M.2 固态硬盘',
      detail: '拧下末端固定螺丝 → 尾端翘起约 20° 脱开固定柱 → 沿插座方向斜插拔出。金手指勿触碰。',
      target: 'ssd',
      camera: { pos: [0.9, 0.6, 0.75], tgt: [0.6, 0.15, 0.05] },
    },
  },
};
