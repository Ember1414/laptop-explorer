/* ============================================================
 * sceneTree.js — 场景树顶层拼装
 * 各部件 build 函数来自 models/ 模块,这里只负责组织树结构。
 *
 * 节点结构:
 * {
 *   id,             // 唯一标识。父模型中 name === id 的 Object3D 即点击入口
 *   label, description,
 *   cameraDistance, // 进入该节点时相机到目标点的距离
 *   model,          // () => THREE.Object3D  懒加载
 *   simulate,       // (dt, obj) => void     节点级逐帧逻辑
 *   children,
 * }
 * 模型内部入场动画:group.userData.tick = (dt, t) => void
 * 键盘按压反馈:键帽数组挂 group.userData.keys(管理器驱动)
 * ============================================================ */

// 叶子节点的展示模型:单独展示放大版部件,缓慢旋转(原理动画后续阶段实现)
function leaf(id, builder, scale, cameraDistance, label, description, spin = 0.35) {
  return {
    id, label, description, cameraDistance,
    model() { const g = builder(); g.scale.setScalar(scale); return g; },
    simulate(dt, obj) { obj.rotation.y += dt * spin; },
    children: [],
  };
}

// R4 新增部件叶子:由 models/io/portSockets.js 的目录统一构建(3D + 结构/原理图 + 动画)
function portLeaf(id, label, description, cameraDistance) {
  const p = LX.models.ports.byId(id);
  return {
    id, label, description,
    cameraDistance,
    model() {
      const g = LX.models.ports.buildDetail(id);
      // 缓慢自转便于观察接口三面(图解面向默认观察方向)
      g.userData._spin = true;
      return g;
    },
    simulate(dt, obj) { if (obj.userData._spin) obj.rotation.y += dt * 0.25; },
    children: [],
  };
}

const SCENE_TREE = {
  id: 'laptop',
  label: '笔记本电脑',
  description: 'Ember 14(EM1401,尺寸与结构参考 X1 Carbon Gen 11)的 14 英寸机身:315.6×222.5mm,合盖 15.4mm,前薄后厚。顶盖是碳纤维增强塑料的哑光深黑,掌托与底盖是镁合金加黑涂层——不是银色拉丝铝。屏幕有效区 301.6×188.5mm(16:10,防眩光),键盘 19.05mm 键距、1.5mm 键程并带 TrackPoint 红帽与三只实体按键,触控板 110×65mm 黑玻璃。左侧双 Thunderbolt 4、HDMI、USB-A,右侧 USB-A、耳麦孔、Nano 锁孔都真实开在墙板上;后缘两片排风格栅。点击机身可进入内部(维修姿态:底面朝上)。',
  // R2(C05):首屏主体占安全区 ~72%(spec 3 整机完整观察 70–85%)。
  // 实测校准:5.8→投影宽 0.452,4.2→约 0.62×全宽 ≈ 0.72×安全区宽
  cameraDistance: 4.2,
  model: () => LX.models.laptop.build(),
  simulate: null,
  // F4:经过验收的固定机位(截图存档 docs/samples/)
  views: [
    { id: 'hero', label: '45°', pos: [4.6, 2.6, 4.6], tgt: [0, 0.05, 0] },
    { id: 'front', label: '正面', pos: [0, 0.7, 5.2], tgt: [0, 0.25, 0] },
    { id: 'ports', label: '侧面接口', pos: [-2.4, 0.24, -0.3], tgt: [-1.578, 0.065, -0.5] },
    { id: 'keyboard', label: '键盘', pos: [0.7, 1.9, 0.75], tgt: [0, 0.08, -0.2] },
    { id: 'bottom', label: '底面', pos: [2.0, 0.16, 1.6], tgt: [0, 0.03, 0.2] },
    { id: 'top', label: '俯视', pos: [0.02, 5.4, 0.9], tgt: [0, 0, 0] },
    // Q3:屏幕阅读 —— 动态机位,按当前视口取景使桌面文字 ≈16 CSS px
    { id: 'read', label: '屏幕阅读', dynamic: 'screen' },
  ],
  children: [
    {
      id: 'charger',
      label: '电源适配器',
      description: '整机外的电源砖:把墙上插座的高压交流电变成安全的低压直流。内部流水线:交流输入 → 四只二极管组成的整流桥 → 高频开关管与变压器 → 电容滤波稳压 → 直流输出给电池充电。看发光粒子的颜色:黄(交流)→ 红(高频脉冲)→ 绿(平稳直流)。',
      cameraDistance: 3.6,
      model: () => LX.models.charger.buildDetail(),
      simulate: null,
      children: [],
    },
    {
      id: 'keyboard',
      label: '键盘',
      description: '6 行 US ANSI 键盘(19.05mm 键距、1.5mm 键程、白色背光)。每个键帽下面都有独立的剪式支架和橡胶穹顶;G/H/B 之间是 TrackPoint 红帽,空格排下方是三只实体按键(左/中/右,中键带滚动纹)。点击键帽可以按压,点击那颗高亮键进入单个按键的内部结构。',
      cameraDistance: 2.6,
      // 键盘是扁平的:用近乎垂直的斜俯视取景,键位网格才铺得满安全区;
      // 沿用上一段的 45° 掠射方向会让键帽侧壁互相遮挡,键与键糊成一片。
      frameDir: [0.12, 1, 0.52],
      model: () => LX.models.keyboard.buildKeyboardNode(),
      simulate: null,
      children: [
        {
          id: 'keyswitch',
          label: '单个按键',
          description: '按键的"手感"来自三层结构:橡胶穹顶提供回弹力,剪式支架让键帽平稳上下,两层薄膜电路在穹顶被压实的一瞬间导通(绿色电弧 = 信号发出)。用面板按钮按下和松开,看穹顶压扁与弹性回弹。',
          cameraDistance: 2.8,
          model: () => LX.models.keyboard.keySwitchNode(),
          simulate: null,
          children: [],
        },
      ],
    },
    {
      id: 'touchpad',
      label: '触控板',
      description: '电容式触控板:板下是一张电极网格。手指(胶囊体)靠近时,附近电极的电场线发生形变——芯片测量哪些交叉点的电容变化,就能算出手指坐标(金色十字 = 判定结果)。手指自动扫描,观察电场线如何跟随。',
      cameraDistance: 3.2,
      model: () => LX.models.touchpad.build(),
      simulate: null,
      children: [],
    },
    {
      id: 'camera',
      label: '摄像头模组',
      description: '藏在屏幕边框顶部的摄像头模组:光线穿过镜头组(多片透镜折射聚焦),打在 CMOS 传感器网格上,每个像素把光强转换成电信号。看扫描光线逐行点亮像素,一幅"照片"就这样成形——完成后自动重新曝光,也可用面板按钮重拍。',
      cameraDistance: 3.4,
      model() { const g = LX.models.camera.build(); g.scale.setScalar(1.6); return g; },
      simulate: null,
      children: [],
    },
    {
      id: 'screen',
      label: '显示屏(工作原理)',
      description: '点按屏幕看到的显示原理:左侧是 LCD 五层分解——背光 LED 阵列 → 下偏光片 → 液晶分子 → RGB 滤色片 → 上偏光片;右侧是 OLED 自发光对比;前方 Framebuffer 逐行扫描演示,60Hz/120Hz 可切换感受刷新率。',
      cameraDistance: 6.2,
      model: () => LX.models.display.build(),
      simulate: null,
      children: [],
    },
    {
      id: 'mouse',
      label: '鼠标(光学定位原理)',
      description: '外接光学鼠标的定位原理:底部 LED 照亮表面,CMOS 图像阵列每秒拍摄数千张微观照片,DSP 对比连续帧算出位移增量;滚轮是光栅编码器,按键是微动开关。分解视图 + 采样光路演示。',
      cameraDistance: 3.0,
      model() { const g = LX.models.mouse.buildDetail(); g.scale.setScalar(1.4); return g; },
      simulate: null,
      children: [],
    },
    {
      id: 'hinge',
      label: '转轴(悬停结构)',
      description: '屏幕为什么能停在任意角度而不下垂?转轴里有摩擦片组和齿轮啮合:摩擦片被螺母压紧在转轴柱上,摩擦力矩始终平衡屏幕的重力力矩。看屏幕在几个角度间缓慢停驻——每次都稳稳悬停。',
      cameraDistance: 3.4,
      model: () => LX.models.hinge.buildDetail(),
      simulate: null,
      children: [],
    },
    {
      id: 'interior',
      label: '主机内部',
      description: '维修姿态:机身底面朝上,底盖已经可以整块取下(5 颗防丢螺丝旋出后仍留在盖上,后缘一排卡扣)。看到的是底壳内腔:后缘两只离心风扇分列左右,一根粗压扁热管横贯其间把 CPU 热量送到两侧鳍片;中部主板横贯机身,前舱一大片是 57Wh 电池,两侧各有一只扬声器;M.2 2280 插在主板右侧插座,LPDDR5 直接焊接在板上。按"拆下一步"可以依次取底盖、拔电池插头、拆散热模组、取 SSD,复原为逆序。',
      cameraDistance: 4.2,
      frameDir: [0.34, 1, 0.62], // 稳定的斜俯视:不会被上一段的掠射视线带成"灰板"
      model: buildInteriorModel,
      simulate: null,
      views: [
        { id: 'top', label: '内部俯视', pos: [1.9, 2.0, 2.2], tgt: [0, 0.15, -0.15] },
        { id: 'mbmacro', label: '主板微距', pos: [1.0, 0.55, 0.75], tgt: [0.33, 0.14, 0.03] },
        // 世界坐标:机身翻转后位于 +y 上方;线缆在元件面,装配态被主板遮挡 ——
        // 该机位配合爆炸视图(X)观察屏线/天线层
        {
          id: 'cables', label: '屏线与天线',
          pos: [0.5, 3.4, -0.55], tgt: [0.0, 0.13, -1.30],
          hide: ['motherboard', 'bottom-cover'], collapsePanel: true,
        },
        { id: 'ports', label: '接口内芯', pos: [2.35, 0.24, -0.28], tgt: [1.578, 0.165, -0.5] },
      ],
      children: [
        {
          id: 'motherboard',
          label: '主板',
          description: '主板是一块横贯机身后部的异形板:后缘两个缺口给离心风扇让位,前缘伸出 M.2 2280 插座,两侧板缘直接做 I/O 座。板面是深绿阻焊 + 细铜走线(阻焊覆盖下的铜只比板面略亮,不是裸露金线),过孔成组出现在封装与连接器周边。CPU 是 FCBGA 焊接封装:基板 + 钢质加强框 + 裸露硅片 + 底填胶,没有插槽也没有可掀顶盖。核显与平台 I/O 都在这个封装内,点开 CPU 能看到它们的区域标记。',
          cameraDistance: 3.8,
          frameDir: [0.22, 1, 0.42], // 主板:斜俯视,避免掠射反光把绿板冲成灰板
          // F6:构建后自动合批静态小件(阻容/过孔/螺丝柱),外观零变化;
          // ?nobatch=1 或 window.__noBatch 跳过合批(A/B 回归对照;
          // 注意 sceneManager 会重写 URL,页内测试用 __noBatch 更可靠)
          model: () => {
            const g = LX.models.motherboard.build();
            if (!window.__noBatch &&
                !new URLSearchParams(location.search).get('nobatch')) LX.instanced.batchStatic(g);
            return g;
          },
          simulate: null,
          children: [
            {
              id: 'vrm',
              label: 'VRM 供电模块',
              description: 'VRM 把电池的直流电"切"成高频脉冲再滤回精确的低压直流:MOSFET 高低臂交替高速通断(蓝色/橙色交替发光),电感储能缓冲,输出电容把纹波滤平。看粒子流:输入侧断续脉冲,经过电感与电容后,输出侧已变成均匀直流。',
              cameraDistance: 2.4,
              model: () => LX.models.vrm.buildDetail(),
              simulate: null, // 粒子流与开合动画在 userData.tick 中驱动
              children: [],
            },
            {
              id: 'gpu',
              label: 'GPU(集成显卡)',
              description: 'Iris Xe 集成显卡:与 CPU 同在一个 FCBGA 封装里,没有独立显存颗粒——渲染时直接读写主板上的 LPDDR5。裸片上那圈细线框只是教学区域标记(不是实物丝印,也不代表 die 内真实版图);点进来看到的是 96 EU 执行单元的**架构示意**。继续往下可以看 3D 画面怎么从顶点变成屏幕像素,以及显示面板的分层构造。',
              cameraDistance: 3.4,
              model: () => LX.models.gpu.buildNode(),
              simulate: null,
              children: [
                {
                  id: 'raster',
                  label: '光栅化管线',
                  description: '3D 模型是怎么变成屏幕像素的?看这条流水线:① 顶点数据(三个带颜色的点)→ ② 顶点着色器(矩阵实时变换它们的位置)→ ③ 图元装配(点连成三角形线框)→ ④ 光栅化(三角形内部被像素网格逐行填充)→ ⑤ 片元着色(每个像素按光照公式变色)。15 秒一个循环,盯着活跃的高亮段看。',
                  cameraDistance: 8.2,
                  model: () => LX.models.raster.build(),
                  simulate: null,
                  children: [],
                },
                {
                  id: 'display',
                  label: '显示屏面板',
                  description: '左侧是 LCD 的五层分解:背光 LED 阵列 → 下偏光片 → 液晶分子棒(随电压旋转)→ RGB 滤光片 → 上偏光片。右侧是 OLED 对比:没有背光和偏光片,子像素自发光。前方是 Framebuffer 逐行扫描演示——用按钮切换 60Hz / 120Hz 感受刷新率差异。',
                  cameraDistance: 6.2,
                  model: () => LX.models.display.build(),
                  simulate: null,
                  children: [],
                },
              ],
            },
            {
              id: 'rom',
              label: 'BIOS 芯片(ROM)',
              description: '主板上的 BIOS 芯片存着开机固件。按下电源后它最先醒来,执行加电自检(POST):逐项检测 CPU、内存、存储、显示……注意每项耗时不一——内存测试最慢。自检全部打勾后,才把控制权交给操作系统。等待片刻,它会自动重新自检。',
              cameraDistance: 3.6,
              model: () => LX.models.rom.post(),
              simulate: null,
              children: [],
            },
            {
              id: 'chipset',
              label: '芯片组 / 平台 I/O',
              description: '第 13 代 U 系列把平台 I/O(PCH 功能)集成在同一封装里,主板上不再有独立 PCH 芯片——所以这里没有第二颗芯片可拆,只有裸片上的教学区域框。下面的拓扑是**逻辑归属示意**:USB、Thunderbolt、SSD、无线、音频各自挂在平台 I/O 的哪条通道上;实际走线未取得,不画成板面真实布线。',
              cameraDistance: 4.6,
              model: () => LX.models.chipset.build(),
              simulate: null,
              children: [],
            },
            {
              id: 'wifi',
              label: '无线网卡',
              description: '板载焊接的无线模块(CNVi 封装,不可插拔——省下插座空间与天线损耗):主控经两根 IPEX 馈线连到藏在屏幕边框内的天线。天线发出同心圆电磁波——数据靠它收发。旁边留有空置的 M.2 2242 位,可加装 4G/5G 模块。',
              cameraDistance: 3.6,
              model: () => LX.models.wifi.build(),
              simulate: null,
              children: [],
            },
            {
              id: 'codec',
              label: '音频编解码芯片',
              description: '声音是连续的模拟波,电脑只认离散的数字。录音时 ADC 把波形采样+量化成阶梯状数字;播放时 DAC 把数字还原成平滑波形驱动扬声器(旁边晶振提供精确采样时钟)。',
              cameraDistance: 3.4,
              model: () => LX.models.audioCodec.build(),
              simulate: null,
              children: [],
            },
            {
              id: 'cpu',
              label: 'CPU(处理器)',
              description: 'i7-1355U 是 FCBGA 焊接封装:基板 + 钢质加强框 + 裸露硅片 + 底填胶。没有金属顶盖可以掀、没有插槽、也没有压杆——散热器的冷板直接压在硅片上(中间只有一薄层导热材料)。裸片上的彩色分区是**教学功能示意**,不是真实版图。进入裸片可以看指令流水线。',
              cameraDistance: 2.6,
              model: () => LX.models.cpu.package(),
              simulate: null, // 掀盖动画在 userData.tick
              children: [
                {
                  id: 'pipeline',
                  label: '流水线(芯片内部)',
                  description: '放大后的硅裸片:一条指令依次经过 取指 IF → 译码 ID → 执行 EX → 写回 WB 四段流水隧道,胶囊就是正在流动的指令。右侧面板输入玩具汇编程序,点"运行"跟随镜头看它们流动,或用"单步"逐条观察。',
                  cameraDistance: 4.4,
                  model: () => LX.models.pipeline.build(),
                  simulate: null,
                  children: [
                    {
                      id: 'alu',
                      label: 'ALU(全加器)',
                      description: '执行阶段的心脏:用标准的 AND/OR/XOR 门符号搭出一个全加器。加法输出绿色高亮,进位 Cout 传播路径红色高亮。下方按钮可手动切换输入 A/B/Cin,观察门与信号线如何响应;不操作时自动循环真值表。',
                      cameraDistance: 3.0,
                      model: () => LX.models.alu.build(),
                      simulate: null,
                      children: [
                        {
                          id: 'transistor',
                          label: '晶体管(MOS 与 PN)',
                          description: 'CPU 里数十亿个开关是 MOSFET:栅极电压超过阈值(约 0.4V,模拟值)时,衬底表面反型出电子沟道,源漏导通;低于阈值则截止——电压控制电压,几乎不耗静态电流。中间剖面拖动栅压看沟道亮起、电子从源流向漏;右侧 CMOS 反相器:输入 1 时 NMOS 把输出拉到 0,输入 0 时 PMOS 拉到 1,点按钮切换。左侧保留 PN 结基础对照:正偏导通、反偏截止,是所有半导体开关的物理起点。',
                          cameraDistance: 4.4,
                          model: () => LX.models.transistor.build(),
                          simulate: null,
                          children: [
                            {
                              id: 'vacuumtube',
                              label: '电子管(对照)',
                              description: '晶体管之前,人们用真空电子管做同样的事:灯丝加热阴极,电子"蒸发"进真空,栅极上的一个小电压决定多少电子能飞到阳极——小电流控制大电流。拖动栅极电压,看电子流被调粗调细;它和晶体管本质上做的是同一件事,只是载体不同。',
                              cameraDistance: 3.4,
                              model: () => LX.models.vacuumTube.build(),
                              simulate: null,
                              children: [],
                            },
                          ],
                        },
                      ],
                    },
                    {
                      id: 'registers',
                      label: '寄存器组',
                      description: '流水线最末端的存储单元:8 个寄存器槽,写入光不断扫过并翻转各位的值。寄存器是 CPU 内最快的存储——每个时钟周期都能读写。',
                      cameraDistance: 3.2,
                      model: () => LX.models.registers.build(),
                      simulate: null,
                      children: [],
                    },
                    {
                      id: 'cache',
                      label: '缓存(命中/未命中)',
                      description: '为什么需要缓存?点下方按钮对比:命中时数据从 L1 直达寄存器——又快又稳;未命中时要从内存经 L3→L2→L1 逐级搬运,进度条与脉冲提示漫长的等待。缓存用小容量换快速度,把常用数据放在离核心最近的地方。',
                      cameraDistance: 4.6,
                      model: () => LX.models.cache.build(),
                      simulate: null,
                      children: [],
                    },
                  ],
                },
              ],
            },
            /* R3:板载内存 = 主板上的器件(焊在板上),挂在 motherboard 下。
             * 原来它是 interior 的兄弟节点,而主板模型里没有这个入口 →
             * "在主板界面点板载内存无效"。 */
            {
              id: 'memory',
              label: '板载内存(LPDDR)',
              description: 'LPDDR 内存颗粒直接焊在主板上(板载内存),没有插槽、不可更换——换来的是更薄的机身、更短的走线和更低的功耗。颗粒里是数以亿计的存储单元,点击进入阵列看看一次寻址是怎么发生的。',
              cameraDistance: 2.4,
              model: () => LX.models.ram.package(),
              simulate: null,
              children: [
                {
                  id: 'ramarray',
                  label: '存储单元阵列',
                  description: '放大后的内存阵列:4 万个存储单元按 200×200 网格排布(真实芯片为数亿个,这里做了 LOD 降采样)。在右侧面板输入行/列地址,看行译码器与列译码器的选通光线沿总线传播,精确命中交叉点的那一个单元。',
                  cameraDistance: 4.6,
                  model: () => LX.models.ram.array(),
                  simulate: null,
                  children: [
                    {
                      id: 'cell',
                      label: '存储单元(1T1C)',
                      description: '一个 DRAM 存储单元 = 1 个晶体管 + 1 个电容。电容里"液体"的电荷量表示存的是 1 还是 0——注意电荷会缓慢泄漏(液面下降),降到警戒线就要刷新。这就是 DRAM 需要不停刷新的原因。用按钮试试充电与放电。',
                      cameraDistance: 2.8,
                      model: () => LX.models.ram.cell(),
                      simulate: null,
                      children: [],
                    },
                  ],
                },
              ],
            },
            /* R4 新增:5 个"可讲原理"的板级器件(都带自动动画) */
            {
              id: 'pmic',
              label: 'PMIC(电源时序)',
              description: '主板上电不是"一把全开"。PMIC / EC 按固定顺序逐路使能:先给 CPU 供电域(VCCIN),等这一路 Power-Good 拉高,再放开内存与 IO 电源……四路电源依次爬升,每路一盏 PG 灯。为什么不能同时开?各路输入电容同时充电会产生数倍浪涌电流,可能把适配器拉死、甚至触发闩锁。',
              cameraDistance: 2.4,
              frameDir: [0.15, 1, 0.5],
              model: () => LX.models.board.pmic(),
              simulate: null,
              children: [],
            },
            {
              id: 'clocktree',
              label: '时钟树(晶振与 PLL)',
              description: '整块板只有一个心跳:24MHz 石英晶振。PLL 把它倍频成 CPU 的 2.4GHz、核显的 1.3GHz、环形总线的 4.0GHz——三条通道上脉冲的疏密就是频率高低。晶振只负责"准",PLL 负责"快";两者的相位锁定后,全系统才有时序可言。',
              cameraDistance: 2.4,
              frameDir: [0.15, 1, 0.5],
              model: () => LX.models.board.clockTree(),
              simulate: null,
              children: [],
            },
            {
              id: 'ecmatrix',
              label: 'EC 与键盘矩阵',
              description: '键盘不是每个键一根线。EC 把 8 列 6 行拉成矩阵:逐行拉低、同时读所有列;某行被拉低时若某列有键按下,交叉点导通,EC 就得到(行,列),再查表换成扫描码。78 个键只要 14 根线——这就是矩阵键盘省线的原理,屏幕上那条移动的蓝色行就是正在被扫描的行。',
              cameraDistance: 2.6,
              frameDir: [0.15, 1, 0.5],
              model: () => LX.models.board.ecMatrix(),
              simulate: null,
              children: [],
            },
            {
              id: 'chargeric',
              label: '充电 IC(CC/CV)',
              description: '锂电池充电分两段:电量低时恒流(CC)大电流快充,电压一路爬到 4.2V;到 4.2V 后转恒压(CV),电流指数下降,最后涓流收尾。橙色柱是电压、青色柱是电流——看它从"电流顶满"过渡到"电压顶满、电流塌下来"。这也是为什么最后 20% 充得特别慢。',
              cameraDistance: 2.6,
              frameDir: [0.15, 1, 0.5],
              model: () => LX.models.board.chargerIC(),
              simulate: null,
              children: [],
            },
            {
              id: 'hallsensor',
              label: '霍尔传感器(合盖检测)',
              description: '屏盖边框里嵌一小块磁铁,机身对应位置是霍尔片。合盖时磁铁靠近,霍尔片感受到磁场翻转输出,EC 据此判定"盖子合上"并进入睡眠——全程没有机械触点,寿命比微动开关长得多。左边红色方块是磁铁,它在滑动就是开合盖;磁铁贴近时场线收拢、指示灯转橙、下方方波整体翻转。',
              cameraDistance: 2.4,
              frameDir: [0.15, 1, 0.5],
              model: () => LX.models.board.hallSensor(),
              simulate: null,
              children: [],
            },
          ],
        },
        {
          id: 'battery',
          label: '电池',
          description: '四节软包锂聚合物电芯并排,哑光银色铝塑膜外壳,顶部是极耳与排气阀。点进内部:正极、隔膜、负极、隔膜逐层卷绕成"卷芯"(jelly roll)——充电时锂离子穿过隔膜从正极搬到负极,放电时再搬回来。',
          cameraDistance: 3.6,
          model: () => LX.models.battery.package(),
          simulate: null,
          children: [
            {
              id: 'batterycore',
              label: '卷芯内部(jelly roll)',
              description: '切开的软包:里面不是平铺的三层,而是把正极箔、隔膜、负极箔、隔膜层层卷绕成的螺旋"卷芯"——同样的面积卷出几倍的容量。绿色发光小球是锂离子:点"充电/放电"看它们带着随机热运动穿过隔膜往返迁移。',
              cameraDistance: 3.4,
              model: () => LX.models.battery.buildCore(),
              simulate: null,
              children: [],
            },
          ],
        },
        {
          id: 'cooling',
          label: '风扇与热管',
          description: '单个离心风扇(鼓风机)从侧面吸风,热管把 CPU/GPU 的热量传导到散热鳍片。看热管内部:工质在蒸发端吸热变红(液→气),流到鳍片冷凝变蓝(气→液),持续循环。右侧滑块调 CPU 负载——风扇转速带惯性平滑升降,高转速下叶片出现运动模糊。',
          cameraDistance: 3.0,
          model: () => LX.models.cooling.build(),
          simulate: null,
          children: [],
        },
        {
          id: 'speaker',
          label: '扬声器',
          description: '左右两个细长的扬声器单元,贴着机身两侧边缘安装,尽量不与主板和电池争夺空间。点击其中一个单元,看线圈、磁体与振膜如何把电流变成声音。',
          cameraDistance: 3.6,
          model() { const g = LX.models.speaker.build(); g.scale.setScalar(1.7); return g; },
          simulate(dt, obj) { obj.rotation.y += dt * 0.35; },
          children: [
            {
              id: 'speakerdetail',
              label: '扬声器单元(音圈与振膜)',
              description: '动圈式扬声器的核心:音圈悬在永磁体的磁隙里,音频电流通过线圈产生交变磁场,与永磁体相互作用推动振膜前后振动。右侧滑块调正弦驱动信号——频率改变振动快慢(音调),幅度改变振动强弱(音量),线圈发光与磁隙磁场环随瞬时电流变化。',
              cameraDistance: 2.8,
              model() { const g = LX.models.speaker.buildDetail(); g.scale.setScalar(1.5); return g; },
              simulate: null,
              children: [],
            },
          ],
        },
        {
          id: 'm2',
          label: 'M.2 固态硬盘',
          description: '巴掌大小的 M.2 2280 规格:主控芯片 + 两颗 NAND 闪存颗粒 + 金手指。它取代了老式 2.5 英寸机械硬盘,是笔记本能做轻做薄、开机秒进的功臣。点击 NAND 颗粒,看闪存怎么写入、擦除与垃圾回收。',
          cameraDistance: 2.2,
          model: () => LX.models.ssd.build(),
          simulate: null,
          children: [
            {
              id: 'nand',
              label: 'NAND 颗粒(页与块)',
              description: '闪存按"页"写入(绿色 = 有效数据)、按"块"擦除。用"写入"把块 A 填满,再触发"垃圾回收":有效数据先被逐页搬到备用块 B,然后整块擦除、恢复空白——这就是 SSD 不会像机械硬盘那样原地覆盖写入的原因。',
              cameraDistance: 3.8,
              model: () => LX.models.ssd.buildNand(),
              simulate: null,
              children: [],
            },
          ],
        },
        /* R4 新增 16 个真实部件(外部接口插座 / 散热子件 / 线束连接器),
         * 与现有节点去重,由 models/io/portSockets.js 统一构建。 */
        portLeaf('port-tb4-l1', '左侧 USB-C/TB4 插座 #1', '左缘后侧第一个 Thunderbolt 4 接口(兼 65W 充电口)。金属屏蔽壳 + 中央舌片,上下各 12 触点,正反插皆可。看右侧结构图:USB-C 翻面触点与屏蔽截面。', 2.6),
        portLeaf('port-tb4-l2', '左侧 USB-C/TB4 插座 #2', '左缘第二个 Thunderbolt 4 接口(HDMI 前)。与 #1 同型、独立插座与板脚;两口 lane 分配未取得同板资料,不画成实板走线。', 2.6),
        portLeaf('port-hdmi', 'HDMI 插座', '左缘 HDMI 2.0b 接口。19 引脚金属壳插座,走 4 组 TMDS 差分对 + 时钟 + DDC/热插拔 + 5V。标准 pinout ≠ 板端实际走线。', 2.6),
        portLeaf('port-usba-l', '左侧 USB-A 插座(Always-on)', '左缘前段 USB-A 3.2 Gen1。4 根 USB 2.0 触点 + 5 根 SuperSpeed 触点分层;Always-on 供电是否实装以官方资料为准。', 2.6),
        portLeaf('port-usba-r', '右侧 USB-A 插座', '右缘 USB-A 3.2 Gen1。与左口同型、镜像侧装配;无证据表明其具备 Always-on 供电。', 2.6),
        portLeaf('port-jack', '3.5mm 耳麦组合插座', '右缘 3.5mm TRRS 四段插座。圆筒内壁分段簧片分别接触 L/R/GND/MIC;CTIA/OMTP 定义与检测电路未核实。', 2.6),
        portLeaf('port-kensington', 'Kensington nano 锁孔', '右缘 Kensington NanoSaver 锁孔。机壳金属内衬 + 横向锁舌;内部专利锁机构不臆造。', 2.6),
        portLeaf('fan-rotor-l', '左离心风扇转子/叶轮', '左侧离心风扇转子:26 片后掠叶轮 + 轮毂 + 顶环,轴向进风、切向排风。叶片数/转向为 C 级估算。', 2.6),
        portLeaf('fan-rotor-r', '右离心风扇转子/叶轮', '右侧离心风扇转子,与左风扇同型、镜像出风。左右风扇实际几何差异待核实。', 2.6),
        portLeaf('fin-stack', '散热鳍片组', '后缘两侧镀镍铜鳍片(28 片 × 0.45mm),热管热量在此散给气流,与后墙排风格栅对接。', 2.8),
        portLeaf('heatpipe', '热管与冷头', '单根 8mm 粗压扁热管横贯机身,中央冷头压 CPU。蒸发端吸热汽化、鳍片端冷凝回流。', 2.8),
        portLeaf('cable-wlan-main', 'WLAN 主天线同轴线', '板载 WLAN 主天线 micro-coax:IPEX 座 → 铰链 → 屏框顶部天线。阻抗连续与扣合是关键。', 2.6),
        portLeaf('cable-wlan-aux', 'WLAN 辅天线同轴线', '第二根独立同轴线到另一侧天线,构成 2×2 MIMO / 分集,空间路径与主天线不重复。', 2.6),
        portLeaf('cable-edp', 'eDP 屏幕排线', '主板 eDP 座到屏幕的扁平排线:4 组差分 lane + AUX + HPD + 电源,经铰链通道弯折进屏。', 2.6),
        portLeaf('conn-battery', '电池连接器', '电池到主板插接座。维修第一步"断电池"就是垂直拔起此插头;针脚数/极性待核实。', 2.6),
        portLeaf('cable-speaker', '扬声器线束', '左右扬声器到主板线束与端子,走机壳边缘线槽;功放集成位置/端子极性未知。', 2.6),
      ],
    },
  ],
};

/* ---------- G2:真实规格数据(按节点 id 挂载;来源 docs/reference-device.md) ---------- */
const SPECS = {
  laptop: { '机型': 'Ember 14 · EM1401(参考 X1C G11 · 21HM)', '机身': '315.6 × 222.5 × 15.36 mm', '重量': '1.12 kg', '屏幕': '14" 2240×1400 60Hz IPS', '电池': '57 Wh' },
  interior: { '主板': '298 × 106 mm(结构近似)', '电池': '57 Wh · 螺丝固定', '散热': '双风扇 + 单热管', '内存': 'LPDDR5-6400 板载' },
  motherboard: { '尺寸': '298 × 106 mm(C 级)', '裸板厚': '1.0 mm · 8 层(推算)', 'CPU 封装': 'FCBGA1744 焊接', '接口': 'TB4 ×2 / USB-A ×2 / HDMI 2.0b' },
  cpu: { '核心': '2P + 8E', '线程': '12', '最高频率': '5.0 GHz', '封装': 'FCBGA1744(焊接)' },
  gpu: { '显存': '共享 LPDDR5', '执行单元': 'Iris Xe 96 EU', '架构': 'Xe-LP', '制程': 'Intel 7' },
  memory: { '规格': 'LPDDR5-6400', '速率': '6400 MT/s', '容量': '16 GB', '封装': '板载焊接 · 4 颗' },
  m2: { '规格': '2280', '接口': 'PCIe 4.0 ×4', '容量': '512 GB', '协议': 'NVMe 1.4' },
  nand: { '类型': '3D TLC', '层数': '176 层', '页面': '16 KB', '块大小': '512 页' },
  battery: { '容量': '57 Wh', '电压': '7.6 V', '结构': '4 芯软包', '固定': '螺丝 · 不点胶' },
  batterycore: { '结构': '卷绕式 jelly roll', '正极': 'NCM 三元', '负极': '石墨', '隔膜': 'PE 涂瓷' },
  cooling: { '风扇': 'Ø50 mm 离心 ×2', '叶片': '26 片后掠', '热管': '1 × 8mm 压扁', '鳍片': '2 × 28 片 · 间距 0.93 mm' },
  speaker: { '单元': '2 × 2 W', '阻抗': '4 Ω', '频响': '200 Hz – 20 kHz', '音腔': '封闭式' },
  display: { '尺寸': '14 英寸', '分辨率': '2240 × 1400', '刷新率': '60 Hz', '亮度': '300 nit' },
  screen: { '色域': '100% sRGB', '对比度': '1200:1', '响应': '30 ms', '调光': 'DC 无频闪' },
  keyboard: { '布局': '6 行 US ANSI', '键距': '19.05 mm', '键程': '1.5 mm', '指点杆': 'TrackPoint + 三键' },
  keyswitch: { '结构': '剪式 + 橡胶穹顶', '行程': '1.5 mm', '触发': '薄膜触点', '寿命': '1000 万次' },
  touchpad: { '尺寸': '110 × 65 mm', '类型': '电容玻璃', '采样率': '120 Hz', '手势': '多点触控' },
  hinge: { '开合': '0 – 180°', '阻尼': '1.8 N·m', '结构': '双轴 + 摩擦片', '寿命': '2.5 万次' },
  camera: { '分辨率': '1080p', '传感器': '1/4" CMOS', '像素': '2.0 μm', '视角': '78°' },
  charger: { '功率': '65 W', '输出': '20 V ⎓ 3.25 A', '接口': 'USB-C', '效率': '94%' },
  wifi: { '标准': 'Wi-Fi 6E', '天线': '2×2 MIMO', '频宽': '160 MHz', '封装': '板载焊接' },
  vrm: { '相数': '3 相', '开关频率': '800 kHz', 'MOSFET': '6 颗 DrMOS', '输出': '0.6 – 1.5 V' },
  chipset: { '接口': 'PCIe 4.0 ×8', 'USB': 'USB 3.2 Gen2 ×2', '功耗': '6 W', '封装': 'FCBGA' },
  rom: { '容量': '16 MB', '接口': 'SPI', '功能': 'BIOS / POST', '封装': 'SOIC-8' },
  cache: { 'L1': '48 KB / 核', 'L2': '2 MB / 核', 'L3': '12 MB', '协议': 'MESI' },
  registers: { '数量': '16 × 64-bit', '访问': '1 周期', '类型': '通用寄存器', '可见': '编译器 / 汇编' },
  alu: { '功能': '算逻运算', '位宽': '64-bit', '延迟': '1 周期', '结构': '全加器阵列' },
  pipeline: { '段数': '4 段', '类型': 'IF / ID / EX / WB', '冒险': '转发 + 停顿', '吞吐': '1 指令 / 周期' },
  transistor: { '类型': 'MOSFET(NMOS 示教)', 'PN 对照': '硅 PN 结', '阈值 Vth': '≈0.4 V(模拟值)', '工艺': 'Intel 7 节点(命名,非结构尺寸)' },
  vacuumtube: { '类型': '三极管', '灯丝': '6.3 V / 0.3 A', '增益': 'μ ≈ 20', '年代': '1906 – 1960s' },
  codec: { '采样': '24-bit / 192 kHz', '信噪比': '110 dB', '接口': 'I²S', '功能': 'ADC + DAC' },
  mouse: { '传感器': '光学', '分辨率': '16000 DPI', '采样': '1000 Hz', '按键': '欧姆龙微动' },
};

(function attachSpec(node) {
  if (SPECS[node.id]) node.spec = SPECS[node.id];
  node.children.forEach(attachSpec);
})(SCENE_TREE);
/* ============================================================
 * 内部检修视图(interior)
 *
 * 朝向修正:实机是"底面朝上"打开的 —— 拧下底盖后看到的是底壳内腔,
 * 而 C 壳/键盘在另一侧(朝桌面)。旧实现把内部铺在键盘上方的平面上,
 * 属于"伪内部"(违背 ROUND3_MECHANICAL_SPEC §17)。
 * 现在把整个机身坐标组绕 z 轴翻转 180°(不是镜像),底面朝上、屏幕平放,
 * 因此底盖是从"上方"被抬走的,线束/支撑柱/内腔的相对关系保持真实。
 *
 * 机身坐标(local)与整机完全一致,翻转只发生在 inner 组上,
 * 便于拆装句柄/碰撞/相机都按同一套数据计算。
 * ============================================================ */
function buildInteriorModel() {
  const P = LX.profile;
  const M = LX.materials;
  const g = new THREE.Group();
  g.name = 'interior-root';

  const inner = new THREE.Group();
  inner.name = 'interior-flipped';
  inner.rotation.z = Math.PI;   // 绕 z 翻面:x/y 取反,z 不变(前后方向保持)
  inner.position.y = 0.23;      // 翻面后把机身抬到地面之上
  g.add(inner);

  /* ----- 机壳:C 壳内面 + 四壁(不再用一块假"地板") ----- */
  const deck = LX.models.laptop.buildDeckPlate(false); // 实心顶板 = 内腔的"背"
  inner.add(deck,
    LX.models.laptop.buildSideWall(-1),
    LX.models.laptop.buildSideWall(1),
    LX.models.laptop.buildRearWall(true),
    LX.models.laptop.buildFrontWall());

  // 内侧加强筋 + 键盘支撑柱 + 触控板框(拆开底盖就能看到,属真实内侧工艺)
  const ribMat = M.mat(0x191c20, { roughness: 0.72, metalness: 0.08, roughnessMap: LX.textures.grain() });
  for (const rz of [-0.78, -0.28, 0.22]) {
    const rib = LX.geo.rbox(2.9, 0.006, 0.012, ribMat, 0.002, 1);
    rib.position.set(0, 0.101, rz);
    inner.add(rib);
  }
  for (const rx of [-1.2, -0.4, 0.4, 1.2]) {
    const rib = LX.geo.rbox(0.012, 0.006, 1.9, ribMat, 0.002, 1);
    rib.position.set(rx, 0.101, 0.02);
    inner.add(rib);
  }
  const bossT = [];
  for (const [bx, bz] of [[-1.15, -0.55], [-0.4, -0.55], [0.4, -0.55], [1.15, -0.55],
    [-1.15, 0.28], [-0.4, 0.28], [0.4, 0.28], [1.15, 0.28]]) {
    bossT.push({ p: [bx, 0.097, bz], r: [0, 0, 0] });
  }
  inner.add(LX.instanced.build(new THREE.CylinderGeometry(0.018, 0.022, 0.012, 10), ribMat, bossT));
  // 触控板支撑框(内侧一圈加强)
  const tpf = LX.geo.rbox(1.20, 0.005, 0.75, ribMat, 0.002, 1);
  tpf.position.set(0, 0.1005, P.touchpad.zCenter);
  inner.add(tpf);

  /* ----- 屏幕总成:机器面朝下、上盖向后平放(不穿地面,不撑起机身) ----- */
  const lid = LX.models.laptop.buildScreenLid();
  lid.position.set(0, 0.142, -1.1125); // 与整机同一转轴高度(见 models/laptop.js)
  lid.rotation.x = -Math.PI;   // 180° 平放:与维修台上"屏幕朝下"一致
  lid.userData.noBounds = true; // 平放的盖子会大幅拉偏取景,内部观察以机壳为准
  inner.add(lid);

  /* ----- 底盖(尚未取下时盖在开口上;steps 第 1 步抬起) -----
   * 抬起方向 = 机身坐标 -y(翻面后即世界 +y)。
   * 防丢螺丝旋出后仍留在盖上,卡扣在后缘一排。 */
  const cover = new THREE.Group();
  cover.name = 'bottom-cover'; // 便于验收脚本/拾取定位
  const coverPlate = LX.geo.rbox(3.15, 0.011, 2.16, M.magPaint(), 0.008, 2);
  coverPlate.position.y = 0.0055;
  cover.add(coverPlate);
  // 内侧工艺层:石墨散热贴(分区域,避开螺丝位)
  const graphite = LX.geo.rbox(2.45, 0.003, 1.10,
    M.mat(0x24272c, { roughness: 0.55, metalness: 0.25, roughnessMap: LX.textures.grain() }), 0.004, 1);
  graphite.position.set(0, 0.0125, 0.35);
  cover.add(graphite);
  /* 防丢螺丝必须在**外面**:真机是从底面(拆机时的朝上一面)把 5 颗螺丝旋松,
   * 螺丝仍然挂在底盖上。旧实现把它们放在 y=0.018(盖板内面),翻面维修姿态下
   * 正好被盖板挡住 —— 用户看到的就是"底面的螺丝不可见"。 */
  const screwPts = [[-1.3, -0.95], [1.3, -0.95], [-1.35, 0.58], [1.35, 0.58], [0, 1.0]];
  const headT = [], slotT = [], slotT2 = [];
  for (const [sx, sz] of screwPts) {
    headT.push({ p: [sx, -0.0015, sz], r: [0, 0.35, 0] });   // 头凸出外面 0.75mm
    slotT.push({ p: [sx, -0.0078, sz], r: [0, 0.35, 0] });     // 十字槽落在头面
    slotT2.push({ p: [sx, -0.0078, sz], r: [0, 0.35 + Math.PI / 2, 0] });
  }
  const steel = M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 });
  const slotMat = M.mat(0x14171c, { metalness: 0.6, roughness: 0.4 });
  const screwHeadIM = LX.instanced.build(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 14), steel, headT);
  const slotIM = LX.instanced.build(new THREE.BoxGeometry(0.036, 0.0025, 0.006), slotMat, slotT);
  const slotIM2 = LX.instanced.build(new THREE.BoxGeometry(0.036, 0.0025, 0.006), slotMat, slotT2);
  cover.add(screwHeadIM, slotIM, slotIM2);
  /* 拆盖第 1 步要"看得见螺丝在转":十字槽绕着自身轴转 2.5 圈,
   * 转完卡扣才松脱。记录基矩阵,每帧按回转角重算。 */
  cover.userData.screws = { head: screwHeadIM, slotA: slotIM, slotB: slotIM2, pts: screwPts };
  // 后缘卡扣(一排小塑料钩)
  const clipT = [];
  for (let i = 0; i < 9; i++) clipT.push({ p: [-1.2 + i * 0.3, 0.014, -1.05], r: [0, 0, 0] });
  cover.add(LX.instanced.build(new THREE.BoxGeometry(0.05, 0.006, 0.02),
    M.mat(0x1d2026, { roughness: 0.8 }), clipT));
  cover.position.set(0, 0.0015, 0); // 安装态:盖在开口上(与底盖原位一致)
  inner.add(cover);
  // 取下的底盖放在机身侧面(不参与取景包围盒,避免把内部视距拉远)
  cover.userData.noBounds = true;

  // 内部部件(布局按 X1C G11 拆解资料推算;name 即可点击入口)
  // 垂直堆叠(C 壳内面 0.104 → 元件顶 ≈0.10 → 裸板 0.043..0.053 → 内腔底 0.026)
  const parts = [
    ['motherboard', LX.models.motherboard.build(), 0, 0.0, -0.53],
    ['battery', LX.models.battery.package(), P.interior.battery.x, 0.039, P.interior.battery.z],
    ['cooling', LX.models.cooling.build(), 0, 0.0, 0.0], // 散热模组自带整机坐标
    ['speaker', LX.models.speaker.build(), 0, 0.030, P.interior.speakers.z],
  ];
  // 爆炸视图:沿机身坐标 -y(翻面后 = 世界 +y)分离,不改变装配数据
  const EXPLODE_DIRS = {
    motherboard: [0, -0.22, -0.10],
    battery: [0, -0.34, 0.22],
    cooling: [0, -0.52, -0.16],
    speaker: [0, -0.40, 0.10],
  };
  for (const [name, p, x, y, z] of parts) {
    p.name = name;
    /* 元件面朝向见 docs/round3/qa/ORIENTATION_AUDIT.md:
     * 现模型是"元件朝 +y(键盘侧)",与真机(元件朝底盖、散热模组在底盖侧)相反。
     * 整组镜像试验会把主板包围盒里的不可见占位盒从底盖顶出来、并让 M.2 露在盖外,
     * 所以本轮先不改朝向,只把 SSD 拆除路径改到不穿模(见 tdHandles.ssd)。 */
    p.position.set(x, y, z);
    p.userData.basePos = p.position.clone();
    p.userData.explodeDir = new THREE.Vector3(...(EXPLODE_DIRS[name] || [0, -0.3, 0]));
    inner.add(p);
  }
  /* 电池组装配(D13):实测电池世界 y 0.168…0.238,而底盖内面 0.214 ——
   * 电池从底盖表面穿出 24mm,从上方看就是"盖板上透出白色封边/标签"。
   * 翻转关系:世界 y = 0.23 − 局部 y,因此局部 y +0.033 可把电池压回内腔。
   * 修正后世界 0.135…0.205:低于底盖内面 0.214,高于 C 壳内面 0.126(不穿键盘侧)。 */
  {
    const bat = parts.find(([n]) => n === 'battery');
    if (bat) { bat[1].position.y += 0.028; bat[1].userData.basePos.copy(bat[1].position); }
  }

  // 内部走线:电池/双风扇/扬声器 → 主板对应连接器(端点对齐,不悬空)
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x3c434e, roughness: 0.58, metalness: 0.1 });
  const mkWire = (pts, r = 0.012) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 32, r, 8, false), wireMat);
  };
  // 扁平排线(屏线):分段 BoxGeometry 沿路径拼接,宽度体现 eDP 排线形态
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x454c56, roughness: 0.55, metalness: 0.14 });
  const coaxMat = new THREE.MeshStandardMaterial({ color: 0x8f99a6, roughness: 0.55, metalness: 0.2 });
  const mkRibbon = (pts, w = 0.034, h = 0.005) => {
    const grp = new THREE.Group();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]);
      const len = a.distanceTo(b);
      if (len < 1e-6) continue;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), ribbonMat);
      seg.position.copy(a).add(b).multiplyScalar(0.5);
      seg.lookAt(b);
      grp.add(seg);
    }
    return grp;
  };
  const wires = new THREE.Group();
  wires.name = 'wires'; // 验收/教学可单独定位(装配态被主板遮挡,按 X 爆炸后露出)
  wires.add(
    mkWire([[-0.2, 0.065, 0.33], [-0.3, 0.062, 0.20], [-0.38, 0.058, 0.08], [-0.42, 0.058, 0.0]], 0.010), // 电池 → 板前缘座
    mkWire([[0.88, 0.06, -0.70], [0.75, 0.06, -0.58], [0.65, 0.058, -0.50]], 0.008),                      // 风扇 R → JFAN
    mkWire([[-0.88, 0.06, -0.70], [-0.75, 0.06, -0.58], [-0.65, 0.058, -0.50]], 0.008)                    // 风扇 L → JFAN
  );
  /* R4:线束子件入口 —— 把屏线/天线/扬声器线分别包成带 name 的组 */
  const edpRibbon = mkRibbon([[-0.35, 0.056, -1.00], [-0.31, 0.066, -1.055], [-0.26, 0.100, -1.105],
    [-0.24, 0.132, -1.18], [-0.24, 0.150, -1.34]]);
  edpRibbon.name = 'cable-edp'; // eDP 屏线 1 根:主板 eDP 座 → 铰链 → 屏幕总成内
  const wlanMain = mkWire([[-0.80, 0.064, -0.78], [-0.95, 0.058, -0.92], [-1.08, 0.062, -1.02],
    [-1.18, 0.076, -1.10], [-1.26, 0.102, -1.22], [-1.30, 0.138, -1.50], [-1.31, 0.150, -2.95]], 0.0045);
  wlanMain.name = 'cable-wlan-main'; // WLAN 主天线馈线(IPEX → 左侧天线)
  const wlanAux = mkWire([[-0.80, 0.064, -0.84], [-0.55, 0.058, -0.94], [-0.25, 0.062, -1.03],
    [0.20, 0.076, -1.10], [0.86, 0.102, -1.32], [1.24, 0.138, -1.70], [1.31, 0.150, -2.95]], 0.0045);
  wlanAux.name = 'cable-wlan-aux'; // WLAN 辅天线馈线(IPEX → 右侧天线)
  const spkWires = new THREE.Group();
  spkWires.name = 'cable-speaker'; // 扬声器线束(左右两股)
  spkWires.add(
    mkWire([[-1.34, 0.06, 0.35], [-1.30, 0.055, 0.10], [-1.15, 0.055, 0.02]], 0.008),
    mkWire([[1.34, 0.06, 0.35], [1.30, 0.055, 0.10], [1.15, 0.055, 0.02]], 0.008)
  );
  wires.add(edpRibbon, wlanMain, wlanAux, spkWires);
  inner.add(wires);
  // 屏幕边框内贴片天线 ×2(线缆终点,有依据:21HM 屏框内 2×2 天线,位于屏框顶部两侧)
  for (const ax of [-1.31, 1.31]) {
    const ant = LX.geo.rbox(0.05, 0.008, 0.16,
      M.mat(0xc9a227, { metalness: 0.9, roughness: 0.28 }), 0.003, 1);
    ant.position.set(ax, 0.152, -2.95);
    inner.add(ant);
  }
  // R4:Kensington 锁孔内衬(右墙 z+0.55,与 buildSideWall(1) 的锁孔对齐;仅结构可见)
  const kenGrp = new THREE.Group();
  kenGrp.name = 'port-kensington';
  const kenSlot = LX.geo.rbox(0.07, 0.024, 0.06, M.mat(0x101318, { roughness: 0.7 }), 0.002, 1);
  kenSlot.position.set(1.528, 0.065, 0.55);
  const kenCatch = LX.geo.rbox(0.02, 0.012, 0.012, M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 }), 0.002, 1);
  kenCatch.position.set(1.545, 0.065, 0.57);
  kenGrp.add(kenSlot, kenCatch);
  inner.add(kenGrp);

  /* ----- 拆装流程(装配图驱动,线性步骤 + 逆序复原) -----
   * 第 1 步:取底盖(5 颗防丢螺丝 + 后缘卡扣,整块抬起)
   * 第 2 步:垂直拔起电池插头 第 3 步:散热模组 第 4 步:M.2 SSD */
  const batPlug = new THREE.Group();
  const plugBody = LX.geo.rbox(0.09, 0.014, 0.05, M.mat(0xe8e2d4, { roughness: 0.6, metalness: 0.05 }), 0.003, 1);
  plugBody.position.set(-0.42, 0.069, 0.02);
  const plugLatch = LX.geo.rbox(0.05, 0.006, 0.012, M.mat(0x2b2f36, { roughness: 0.7 }), 0.001, 1);
  plugLatch.position.set(-0.42, 0.064, -0.012);
  batPlug.add(plugBody, plugLatch);
  batPlug.name = 'conn-battery'; // R4:电池连接器子件入口(原 battery-plug 仅作标签,teardown 用对象引用不受影响)
  inner.add(batPlug);

  // M.2 SSD 句柄(m2 组内的 SSD 组)
  let ssdGrp = null;
  for (const c of inner.children) {
    if (c.name !== 'motherboard') continue;
    for (const cc of c.children) {
      if (cc.name === 'm2') for (const ccc of cc.children) {
        if (ccc.type === 'Group' && ccc.children.length >= 2 && !ssdGrp) ssdGrp = ccc;
      }
    }
  }
  if (ssdGrp) ssdGrp.name = 'm2-ssd';

  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const tdHandles = {
    batteryplug: { obj: batPlug, posOff: V3(0, -0.055, 0.035), rotX: -0.55, base: batPlug.position.clone() },
    cooling: { obj: null, posOff: V3(0, -0.30, -0.10), rotZ: -0.05, base: null },
    /* SSD:插座前缘在 +z,卡本体向 +z 伸出 → 拆除是"沿 -z 退出插座",不是往 +z 推。
     * 抬升只留 1.5mm(卡顶 0.083,键盘 C 壳内面 0.104,余量 2.1mm),
     * 旧值 (0,-0.10,+0.26) 一边把卡推向 +z 顶穿前壁,一边抬 10mm 穿过 PCB 与 C 壳,
     * 用户看到的就是"从正面直接穿模到背面"。 */
    ssd: { obj: ssdGrp, posOff: V3(0, -0.015, -0.30), rotX: -0.12, base: ssdGrp ? ssdGrp.position.clone() : V3(0, 0, 0) },
  };
  for (const [, p] of parts) if (p.name === 'cooling') {
    tdHandles.cooling.obj = p;
    tdHandles.cooling.base = p.position.clone();
  }

  // 拆装状态:step = 已完成步骤数(0 = 完整装配态),每帧向目标趋近
  const td = { step: 0 };
  const ORDER = ['cover', 'battery', 'cooling', 'ssd'];
  const tdTargetOf = (key) => {
    const idOf = { batteryplug: 'battery', cooling: 'cooling', ssd: 'ssd' }[key];
    return ORDER.slice(0, td.step).indexOf(idOf) >= 0 ? 1 : 0;
  };
  g.userData.teardown = {
    next() { if (td.step < ORDER.length) { td.step++; return true; } return false; },
    prev() { if (td.step > 0) { td.step--; return true; } return false; },
    reset() { td.step = 0; },
    get step() { return td.step; },
    names: ORDER,
  };
  // 入场 + 爆炸 + 拆装 三者的合成 tick
  let explodeK = 0;
  g.userData.setExplode = (k) => { explodeK = k; };
  const tdK = { cover: 0, batteryplug: 0, cooling: 0, ssd: 0 };
  const _screwM = new THREE.Matrix4(); // 螺丝槽逐帧重算用
  g.userData.tick = (dt, t) => {
    // 入场:部件从机壳内"落位"(很轻,不制造飞行)
    parts.forEach(([, p], i) => {
      const e = LX.Ease.outCubic(Math.min(Math.max((t - 0.35 - i * 0.07) / 0.7, 0), 1));
      p.position.copy(p.userData.basePos);
      p.position.y = p.userData.basePos.y - 0.06 * (1 - e);
      if (explodeK > 0) p.position.addScaledVector(p.userData.explodeDir, explodeK);
    });
    // 底盖:只有 step≥1 才抬起;抬起后悬在机身后上方并倾斜(维修台上的放置姿态)
    tdK.cover += ((td.step >= 1 ? 1 : 0) - tdK.cover) * Math.min(dt * 2.6, 1);
    const ck = Math.min(Math.max(tdK.cover, 0), 1);
    /* R3 拆盖三段式(原来是"抬 7.5mm + 直推 262mm"一条直线,像滑轨):
     * 0–0.30 5 颗螺丝各旋出 2.5 圈(十字槽可见转动);
     * 0.30–0.45 卡扣脱开、盖板抬起 22mm;
     * 0.45–1    移到机身前方放稳,带 0.9° 侧倾(像随手搁在桌上)。 */
    const spin = Math.min(ck / 0.30, 1) * Math.PI * 2 * 2.5;
    const lift = LX.Ease.outCubic(Math.min(ck / 0.45, 1));
    const slide = LX.Ease.inOutCubic(Math.min(Math.max((ck - 0.35) / 0.65, 0), 1));
    cover.position.set(0, 0.0015 - lift * 0.022 - explodeK * 0.30, slide * 2.58);
    cover.rotation.z = slide * 0.015;
    cover.rotation.x = slide * 0.05;
    const sw = cover.userData.screws;
    if (sw && sw.slotA && sw.slotB) {
      for (let i = 0; i < sw.pts.length; i++) {
        const [sx, sz] = sw.pts[i];
        _screwM.makeRotationY(0.35 + spin);
        _screwM.setPosition(sx, -0.0078, sz);
        sw.slotA.setMatrixAt(i, _screwM);
        _screwM.makeRotationY(0.35 + Math.PI / 2 + spin);
        _screwM.setPosition(sx, -0.0078, sz);
        sw.slotB.setMatrixAt(i, _screwM);
      }
      sw.slotA.instanceMatrix.needsUpdate = true;
      sw.slotB.instanceMatrix.needsUpdate = true;
    }
    /* D13 根治:底盖装好(steps=0)时内部件整体不画。
     * 实测合盖状态下主板/散热组的包围盒中心被内部不可见占位盒抬到 y≈0.45,
     * 部分面片因此压到底盖前面 —— 从上方看就是"盖板上透出板子/风扇"。
     * 物理上也说得通:盖子还在,内部本来就看不见;顺便省掉一层被完全遮挡的绘制。
     * 盖板一抬起(ck>0.02)立刻显示,抬升过程正好遮住这一下"出现"。 */
    const showInner = td.step >= 1 || tdK.cover > 0.02;
    for (const [, p] of parts) p.visible = showInner;
    if (wires) wires.visible = showInner;
    // 拆装句柄:向目标平滑趋近(叠加在落位/爆炸之后)
    for (const key of Object.keys(tdHandles)) {
      const h = tdHandles[key];
      if (!h.obj) continue;
      const tgt = tdTargetOf(key);
      tdK[key] += (tgt - tdK[key]) * Math.min(dt * 3.2, 1);
      const e = LX.Ease.outCubic(Math.min(Math.max(tdK[key], 0), 1));
      h.obj.position.copy(h.base).addScaledVector(h.posOff, e);
      if (key === 'cooling') {
        h.obj.rotation.z = h.rotZ * e;
      } else {
        h.obj.rotation.x = h.rotX * e;
      }
    }
  };
  return g;
}
