/* ============================================================
 * data/pcbLayout.js — 主板分区 / 线束 / 器件台账(可审查数据源)
 *
 * 重要边界(见 docs/round3/pcb/GAPS.md):
 *   本文件不是同板照片的配准结果,而是"结构近似"的可控数据:
 *   - 每个分区/线束都有 id、范围、条数,便于逐项与实物照片核对;
 *   - sourceCount 全部为 null(未取得同板参考),因此不能据此宣称
 *     "逐区描线完成";任何界面/报告不得写"精确复刻主板"。
 *   一旦拿到同板正反面高清(G1),按同一 schema 替换坐标与条数即可,
 *   不需要再改 models/mainboard/*。
 *
 * 坐标系:mm,原点 = 板中心;x 向右(机身右),z 向前(机身前)。
 * ============================================================ */
window.LX = window.LX || {};
LX.pcbLayout = {
  board: { W: 298, D: 106, T: 1.0, layers: 8, confidence: 'C' },
  // 阻焊色(照片判定的深绿;不是亮绿"教学板")
  solderMask: '#12301d',

  /* ---------- 分区(用于台账与纹理分块) ---------- */
  regions: [
    { id: 'TOP-A1', label: 'CPU/内存区', x: [-70, 60], z: [-42, 16] },
    { id: 'TOP-A2', label: '供电区(VRM)', x: [60, 130], z: [-10, 46] },
    { id: 'TOP-A3', label: '接口区(左)', x: [-149, -110], z: [-40, 50] },
    { id: 'TOP-A4', label: '存储/无线区', x: [40, 120], z: [-46, -10] },
    { id: 'TOP-A5', label: '音频/电池接口区', x: [-70, 20], z: [16, 50] },
    { id: 'TOP-A6', label: '后缘风扇缺口两侧', x: [-149, -80], z: [-53, -20] },
  ],

  /* ---------- 可辨线束(逐束固定条数;sourceCount 未取得) ----------
   * kind: straight | elbow | serp | fanout | pair
   * w: 线宽 mm(阻焊下可见铜形,细线 0.08–0.15mm)
   */
  bundles: [
    // CPU 封装南侧扇出(到内存/供电的短出线)
    { id: 'B01-CPU-FANOUT', n: 18, w: 0.11, kind: 'fanout', cx: -6, cz: -8, span: 92, len: 15, sourceCount: null },
    // 内存到 CPU 的并行总线(蛇形等长)
    { id: 'B02-MEM-BUS', n: 12, w: 0.10, kind: 'serp', x0: -34, z0: -34, x1: -34, z1: 6, amp: 2.2, gap: 0.34, sourceCount: null },
    // 供电电感 → CPU 核心(每相一条宽铜)
    { id: 'B03-VRM-CORE', n: 3, w: 0.9, kind: 'straight', x0: 66, z0: 4, x1: 22, z1: 4, gap: 5.5, sourceCount: null },
    // 供电控制信号(细线)
    { id: 'B04-VRM-CTRL', n: 5, w: 0.10, kind: 'elbow', x0: 64, z0: 20, x1: 34, z1: 34, gap: 0.45, sourceCount: null },
    // M.2 插座 → 芯片组区域(差分对 4 对 = 8 条)
    { id: 'B05-M2-PCIE', n: 8, w: 0.09, kind: 'pair', x0: 60, z0: 20, x1: 38, z1: -6, gap: 0.22, sourceCount: null },
    // 无线模组 → 天线座(2 根同轴走线区)
    { id: 'B06-WLAN-RF', n: 2, w: 0.20, kind: 'elbow', x0: -96, z0: -22, x1: -128, z1: -30, gap: 0.8, sourceCount: null },
    // 电池接口 → 充电 IC → 供电输入(粗)
    { id: 'B07-BATT-PWR', n: 2, w: 1.4, kind: 'elbow', x0: -40, z0: 44, x1: -74, z1: 22, gap: 1.6, sourceCount: null },
    // 左缘 USB-C 引出(每口一排,含屏蔽地针)
    { id: 'B08-TB4-FANOUT', n: 9, w: 0.09, kind: 'fanout', cx: -134, cz: -30, span: 26, len: 10, sourceCount: null },
    // 音频区模拟走线
    { id: 'B09-AUDIO', n: 6, w: 0.11, kind: 'elbow', x0: -60, z0: 30, x1: -34, z1: 40, gap: 0.4, sourceCount: null },
    // 风扇/键盘/触控 FPC 控制线束
    { id: 'B10-FPC-CTRL', n: 7, w: 0.09, kind: 'elbow', x0: 10, z0: 36, x1: -18, z1: 24, gap: 0.36, sourceCount: null },
    /* ---- R4 增补:按"接口→CPU/连接器→连接器"的真实拓扑补束 ---- */
    // 左缘 HDMI / USB-A → CPU 显示与 USB 通道
    { id: 'B11-HDMI', n: 8, w: 0.09, kind: 'elbow', x0: -136, z0: -18, x1: -46, z1: -30, gap: 0.26, sourceCount: null },
    { id: 'B12-USB-A-L', n: 4, w: 0.12, kind: 'elbow', x0: -136, z0: 8, x1: -52, z1: -6, gap: 0.42, sourceCount: null },
    // 右缘 USB-C ×2 / 音频 → CPU / codec
    { id: 'B13-TB4-R', n: 8, w: 0.09, kind: 'elbow', x0: 134, z0: -22, x1: 52, z1: -12, gap: 0.26, sourceCount: null },
    { id: 'B14-USB-A-R', n: 4, w: 0.12, kind: 'elbow', x0: 134, z0: 14, x1: 58, z1: 24, gap: 0.42, sourceCount: null },
    { id: 'B15-AUDIO-R', n: 5, w: 0.11, kind: 'elbow', x0: 126, z0: 34, x1: 96, z1: 30, gap: 0.34, sourceCount: null },
    // 电池 → 充电电路 → 系统供电(主电流路径,宽铜)
    { id: 'B16-BATT-MAIN', n: 2, w: 2.2, kind: 'elbow', x0: -40, z0: 50, x1: 30, z1: 34, gap: 3.4, sourceCount: null },
    // eDP 屏线座 → 铰链方向(4 对差分)
    { id: 'B17-EDP', n: 8, w: 0.09, kind: 'pair', x0: -70, z0: -46, x1: -96, z1: -20, gap: 0.22, sourceCount: null },
    // 风扇座(左右)→ 供电区
    { id: 'B18-FAN', n: 4, w: 0.14, kind: 'elbow', x0: -104, z0: -40, x1: -58, z1: -12, gap: 0.5, sourceCount: null },
    // 键盘/触控 FPC(前缘)→ EC
    { id: 'B19-KB-FPC', n: 10, w: 0.08, kind: 'straight', x0: -8, z0: 46, x1: -8, z1: 22, gap: 0.3, sourceCount: null },
    // SMBus / 电源管理(细线,供电区与 CPU 之间)
    { id: 'B20-SMBUS', n: 3, w: 0.10, kind: 'elbow', x0: 70, z0: 42, x1: 20, z1: 26, gap: 0.4, sourceCount: null },
  ],

  /* ---------- 板面走线场(成组的平行细线,填充空旷区;确定性生成) ---------- */
  fields: [
    { id: 'F01', x0: -120, z0: -44, x1: 40, z1: -32, n: 14, pitch: 0.9, w: 0.09, jog: 10 },
    { id: 'F02', x0: -120, z0: 38, x1: 60, z1: 44, n: 10, pitch: 0.85, w: 0.09, jog: 8 },
    { id: 'F03', x0: 20, z0: -46, x1: 120, z1: -34, n: 12, pitch: 0.95, w: 0.09, jog: 12 },
    { id: 'F04', x0: 76, z0: -20, x1: 132, z1: 40, n: 9, pitch: 1.0, w: 0.10, jog: 9 },
    { id: 'F05', x0: -132, z0: -26, x1: -70, z1: 34, n: 8, pitch: 1.0, w: 0.10, jog: 9 },
    { id: 'F06', x0: -66, z0: 8, x1: 10, z1: 30, n: 11, pitch: 0.8, w: 0.08, jog: 7 },
    { id: 'F07', x0: 30, z0: 12, x1: 96, z1: 8, n: 10, pitch: 0.85, w: 0.09, jog: 8 },
    { id: 'F08', x0: -96, z0: -46, x1: -8, z1: -40, n: 7, pitch: 0.9, w: 0.09, jog: 6 },
  ],

  /* ---------- 无件焊盘(预留位 / 测试点,丝印留框) ---------- */
  padGroups: [
    { id: 'P01', x: -86, z: 6, cols: 6, rows: 2, pitch: 2.2, w: 1.2, d: 0.8 },
    { id: 'P02', x: 44, z: -24, cols: 8, rows: 2, pitch: 1.8, w: 1.0, d: 0.7 },
    { id: 'P03', x: 96, z: -6, cols: 5, rows: 3, pitch: 2.4, w: 1.4, d: 1.0 },
    { id: 'P04', x: -20, z: 40, cols: 10, rows: 1, pitch: 1.6, w: 0.9, d: 1.2 },
  ],

  /* ---------- 3D 贴片器件簇(0402/0603 级;数量确定,可核对) ---------- */
  passiveClusters: [
    { id: 'C01', x: -18, z: -30, w: 44, d: 34, n: 46, seed: 11 },   // CPU 周边去耦
    { id: 'C02', x: 96, z: 18, w: 46, d: 40, n: 44, seed: 12 },     // VRM 周边
    { id: 'C03', x: -60, z: 34, w: 40, d: 26, n: 30, seed: 13 },    // 音频/电池接口
    { id: 'C04', x: -118, z: -6, w: 30, d: 46, n: 34, seed: 14 },   // 左缘接口 ESD
    { id: 'C05', x: 20, z: 30, w: 36, d: 22, n: 26, seed: 15 },     // EC/FPC 周边
    { id: 'C06', x: 116, z: -28, w: 26, d: 30, n: 22, seed: 16 },   // 右缘接口
  ],

  /* ---------- 过孔(只在有依据的位置成组出现,不做全板随机撒点) ----------
   * 当前依据:连接器/封装周边的缝合孔组(工艺常识,标 C 级)。
   * 位置为成组阵列,数量固定,可逐组核对。 */
  viaGroups: [
    { id: 'V01-CPU-PERIM', x: -6, z: -8, cols: 12, rows: 8, pitch: 7.6, r: 0.15 },
    { id: 'V02-EDGE-W', x: -144, z: 0, cols: 2, rows: 14, pitch: 7.0, r: 0.15 },
    { id: 'V03-EDGE-E', x: 140, z: 0, cols: 2, rows: 14, pitch: 7.0, r: 0.15 },
    { id: 'V04-M2', x: 62, z: 10, cols: 4, rows: 6, pitch: 4.0, r: 0.13 },
  ],

  /* ---------- 器件(placement;不含型号,型号未取得) ---------- */
  parts: [
    { id: 'U-CPU', kind: 'bga', x: 0, z: -8, w: 35, d: 24, h: 1.6, note: 'i7-1355U FCBGA1744(封装尺寸为手册级,C)' },
    { id: 'U-DRAM1', kind: 'lpddr', x: -46, z: -26, w: 13, d: 10, h: 0.9 },
    { id: 'U-DRAM2', kind: 'lpddr', x: -46, z: -12, w: 13, d: 10, h: 0.9 },
    { id: 'U-DRAM3', kind: 'lpddr', x: -46, z: 2, w: 13, d: 10, h: 0.9 },
    { id: 'U-DRAM4', kind: 'lpddr', x: -46, z: 16, w: 13, d: 10, h: 0.9 },
    { id: 'U-WLAN', kind: 'module', x: -104, z: -24, w: 16, d: 12, h: 1.4, note: '板载焊接模组(资料冲突已登记)' },
    { id: 'J-M2', kind: 'connector', x: 62, z: 54, w: 24, d: 4, h: 2.5 },
    { id: 'J-BATT', kind: 'connector', x: -40, z: 52, w: 14, d: 5, h: 2.2 },
  ],
};
