/* ============================================================
 * data/deviceProfile.js — 设备尺寸与装配骨架(F0/F1 单一数据源)
 *
 * 参考机型:Lenovo ThinkPad X1 Carbon Gen 11 (Machine Type 21HM)
 *   身份与未锁定项:docs/round3/reference/DEVICE_LOCK.md
 *   资料与缺口:docs/round3/reference/SOURCES_AND_GAPS.md
 * 站内品牌为虚构 Ember 14(EM1401):尺寸、结构与配置参考上述机型,
 * 机身丝印与标签不使用真实厂商商标;学习用复刻,不表示官方授权。
 *
 * 坐标约定(整机坐标系,1 场景单位 = 100 mm):
 *   x: 左右(右为正)  z: 前后(前为正)  y: 向上
 *   原点 = 机脚底面中心(y=0 落地面)
 * 所有几何尺寸同时给出 mm 与场景单位(u = mm/100),
 * 置信度: [official]=官方规格核对 [photo]=照片推算 [est]=工程估算
 * ============================================================ */
window.LX = window.LX || {};
LX.profile = (function () {
  const u = (mm) => mm / 100;

  /* ---------- 身份(只放已核对项;未锁定项不写值) ---------- */
  const identity = {
    brand: 'Ember',
    family: 'X1 Carbon Gen 11',
    machineType: '21HM',
    mtm: null,                 // 未取得:见 DEVICE_LOCK §2
    boardPartNumber: null,     // 未取得:主板 P0 未通过
    cpu: 'Intel Core i7-1355U (2P+8E, FCBGA1744, 焊接)',
    memory: '16 GB LPDDR5-6400 板载焊接(4 颗颗粒,容量分配为示意)',
    panel: '14" IPS 2240×1400 16:10 · 300 nit · 60 Hz · 非触摸(基础款)',
    ssd: 'M.2 2280 PCIe 4.0 ×4(型号未锁定)',
    wifi: '板载焊接 Wi-Fi 6E 模组 + 2×IPEX(资料存在冲突:见 DEVICE_LOCK §2)',
    battery: '57 Wh 锂聚合物 · 螺丝固定',
    charger: '65 W USB-C (20 V ⎓ 3.25 A)',
    keyboard: '6 行 US ANSI · 19.05 mm 键距 · 1.5 mm 键程 · 白色背光 · TrackPoint',
    camera: 'FHD 1080p + 电子隐私开关',
    disclaimer: '学习用三维复刻 · 非官方产品页',
  };

  /* ---------- 机身外壳 ---------- */
  const body = {
    W: u(315.6), D: u(222.5), Hclosed: u(15.36),      // [official] 合盖三围
    footH: u(1.5), footR: u(7),                        // [photo] 脚垫
    // 底壳(D 壳)壁厚与内腔
    bottomT: u(1.1),                                   // [est] 底盖壁厚
    deckBottom: u(10.4), deckT: u(1.2),                // [photo] C 壳下沿高 / 顶板厚
    deckTop: u(11.6),                                  // = footH + 10.1+1.2 派生
    wallT: u(5),                                       // [photo] 侧墙视觉厚度(含卷边)
    wedge: { frontH: u(12.6), rearH: u(15.36) },       // [photo] 前薄后厚楔形
  };

  /* ---------- 屏幕总成(上盖) ---------- */
  const lid = {
    hingeY: u(11.6), hingeZ: -body.D / 2,              // 转轴轴线(贴 C 壳顶面高度)
    len: u(220.7),                                     // 合盖时盖板 z 向长度(留铰链缝)
    gap: u(1.8),                                       // 铰链缝(盖板后缘到机身)
    t: u(3.76),                                        // [official 派生] 合盖总厚 15.36-11.6
    shellT: u(1.3),                                    // [photo] A 壳板厚
    panelT: u(2.4),                                    // [photo] 面板模组厚
    bezel: { top: u(7), bottom: u(22), side: u(7) },   // [photo] B 面边框(下巴带品牌印字)
  };
  const screen = {
    // [几何推算] 14.0" 16:10 对角线 355.6mm → 301.55 × 188.47
    W: u(301.55), H: u(188.47),
    panel: '14" IPS 2240×1400 · 300nit · 60Hz',        // [official] 基础面板(非 OLED)
    activeTopZ: lid.gap + lid.len - u(10),             // 有效区顶缘(盖板局部,自转轴)
    canvasW: 1024, canvasH: 640,                       // 16:10 内容画布(与面板同比)
  };

  /* ---------- 键盘 / 触控板 ---------- */
  const kb = {
    pitch: u(19.05),                                   // [official 类] 标准 19.05mm(0.75")键距
    rows: 6, cols: 15,
    wellW: u(292), wellD: u(117.5),                    // 键帽井:6 行全高 + 边框余量
    travel: u(1.5),                                    // [official] 键程
    capH: u(3.0),                                      // [photo] 键帽露出高度
    // 键帽井(z 中心,世界坐标):井后缘 -0.9425 → 前缘 +0.2325
    zCenter: -0.355,
  };
  /* TrackPoint:帽体 Ø4.5mm,露出键帽面约 1.3mm;三键在空格排下方。
   * [photo] 位置按键位推算(G/H/B 之间),不是实测值。 */
  const trackpoint = {
    capR: u(2.25), capH: u(1.3), shaftR: u(0.9),
    x: 0, z: kb.zCenter + u(9.5),                      // 键帽井内 G/H/B 之间
    btnRow: { w: u(11.5), h: u(6.5), gap: u(1.0), z: kb.zCenter + u(64) },
  };
  const touchpad = {
    W: u(110), H: u(65),                               // [official] 玻璃一体式
    zCenter: u(68.5),                                  // 前缘距机身前缘 10.25mm [photo]
    gap: u(0.8),                                       // 四周露缝
  };

  /* ---------- 接口(X1C G11 官方布局;侧别:左=-x / 右=+x) ----------
   * 左侧自后向前: TB4-C ×2, HDMI 2.0b, USB-A(always-on)
   * 右侧自后向前: USB-A, 3.5mm 耳麦, Kensington 锁孔              */
  const ports = [
    { side: -1, z: -0.82, type: 'usb-c',  label: 'TB4 #1',  openW: u(9.0),  openH: u(3.4),  shellD: u(12) },
    { side: -1, z: -0.56, type: 'usb-c',  label: 'TB4 #2',  openW: u(9.0),  openH: u(3.4),  shellD: u(12) },
    { side: -1, z: -0.24, type: 'hdmi',   label: 'HDMI',    openW: u(14.2), openH: u(5.0),  shellD: u(14) },
    { side: -1, z: +0.12, type: 'usb-a',  label: 'USB-A',   openW: u(12.0), openH: u(4.8),  shellD: u(13) },
    { side: +1, z: -0.72, type: 'usb-a',  label: 'USB-A',   openW: u(12.0), openH: u(4.8),  shellD: u(13) },
    { side: +1, z: -0.28, type: 'jack',   label: '3.5mm',   openR: u(3.5),  shellD: u(9) },
    { side: +1, z: +0.55, type: 'kensington', label: 'Nano Lock', openW: u(7.2), openH: u(2.2), shellD: u(6) },
  ];
  const portY = u(6.5); // 接口中线高度(自地面,含脚垫)[photo]

  /* ---------- 内部布局([photo]拆解文字推算,缺口已登记) ---------- */
  const interior = {
    floorY: body.footH + body.bottomT,                 // 内腔底(底盖内面)
    // 主板尺寸唯一来源(geometry/规格表都从这里取)。
    // D=106:与后墙内面平齐;C 级:无同板照片配准,见 docs/round3/pcb/GAPS.md
    board: {
      W: u(298), D: u(106), zCenter: -0.53,
      pcbT: u(1.0),                    // 裸板厚度(独立于器件高度,不再用 5mm 视觉基座)
      mountY: u(4.3),                  // 板底面高度(支撑柱顶)
      confidence: 'C',
    },
    fans: { r: u(25), t: u(5.5), z: -0.84, centers: [[-1.02, -0.84], [1.02, -0.84]] },
    fins: { cx: 0.55, z: -0.88, W: u(30), D: u(32), n: 28, finT: u(0.45) },
    heatpipe: { W: u(8), T: u(2.5) },                  // 单根粗压扁热管
    cpu: { x: 0, z: -0.62, pkgW: u(35), pkgD: u(24), dieW: u(18), dieD: u(13) }, // FCBGA1744 [datasheet: 45×37.5mm 封装 + 内框;本站取可见芯片尺寸]
    battery: { W: u(230), D: u(70), T: u(5.5), x: -0.15, z: 0.66 },   // 57Wh [official 容量;外形按同类软包推算]
    ssd: { x: 0.62, zConn: 0.02, len: u(80), W: u(22) },              // M.2 2280
    speakers: { cx: 1.4, z: 0.68, W: u(20), D: u(70) },               // 2×2W [official]
    screws: { bottom: 5 },                             // [official 拆解] 5 防丢螺丝
    // 转轴两只(左右),不是一根通轴;[photo] 数量可辨,内部结构未取得
    hinges: { x: [-1.28, 1.28], len: u(38), r: u(3.2) },
  };

  /* ---------- 外观工艺 ----------
   * G11 顶盖为碳纤维增强塑料(CFRP)哑光深黑,掌托/底盖为镁合金 + 哑光黑涂层。
   * 旧配置用"银色拉丝铝"是历史设计差异,本轮作废。
   * 颜色/粗糙度按照片判定为 C 级(无光谱/色卡测量)。 */
  const finishes = {
    topColor: 0x1b1d20,   // A 壳 CFRP 哑光深黑
    deckColor: 0x202225,  // C 壳镁合金 + 黑涂层
    bottomColor: 0x202225,
    keyColor: 0x1e2126,   // 键帽深灰黑
    trackpointRed: 0xb3151b,
    logoRed: 0xd0021b,
  };

  return {
    unitMm: 100,
    deviceName: 'Ember 14 (EM1401) · 参考 X1 Carbon Gen 11 · 学习用复刻',
    identity, body, lid, screen, kb, trackpoint, touchpad, ports, portY, interior, finishes,
    mm: u,
  };
})();
