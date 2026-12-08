# Laptop Explorer

浏览器里的 3D 笔记本拆解教学。站内品牌为虚构的 **Ember 14(EM1401)**,尺寸、结构与配置参考 Lenovo ThinkPad X1 Carbon Gen 11(21HM);从整机一路点进主板、CPU、流水线、ALU,直到晶体管与电子管——**57 个节点、最深 8 层**,大多数节点都带可操作的原理动画。

在线预览:<https://laptop-explorer.pages.dev>

纯前端、零构建:原生 ES5 + `window.LX` 全局命名空间,Three.js r147 走 CDN,没有打包器、没有运行时依赖。

<p align="center">
  <img src="docs/images/laptop-hero.jpg" width="100%" alt="整机 45° 视角:开盖的机身、可交互的 EmberOS 桌面,旁边是电源适配器与鼠标">
</p>

<p align="center">
  <img src="docs/images/interior-teardown.jpg" width="49%" alt="主机内部:底盖取下后可见主板、双风扇、散热模组与电池">
  <img src="docs/images/cpu-package.jpg" width="49%" alt="CPU 封装特写:封装盖、基板与 P/E 核心的裸片版图">
</p>

<p align="center"><i>以上均为应用内实时渲染截图:整机 45° · 拆下底盖的内部 · CPU 封装</i></p>

## 功能

**探索与导航**
- 场景树逐层下钻:点击部件即聚焦,再点一次进入其内部;面包屑与 `☰ 模块导航`(可搜索)可直达任意节点
- 精确拾取:真实网格命中优先于隐形命中盒,悬停高亮"指哪判哪";每个子节点在父模型中都有 `name === id` 的真实几何入口
- 固定机位:正面 / 45° / 俯视 / 特写(`1`~`4`),另有整机与内部的专用机位(侧面接口、底面、屏幕阅读)
- 隔离(`I`)与爆炸视图(`X`,带程度滑块),`ESC` 依次退出隔离 / 聚焦 / 层级
- 自动导览、截图导出(当前尺寸 / 3840 长边 / 3840×2160)、帮助面板
- URL 承载状态:节点、相机位置与目标、爆炸程度、画质档位都写进地址栏,链接可直接分享同一构图

**视觉与性能**
- PBR 材质 + PMREM 环境反射,`?env=studio`(暗室柔光箱,展示用)/ `?env=neutral`(均匀亮室,检查用)
- 后期链:Render → SSAO → Bloom → 暗角 → Gamma → FXAA,`?fx=` 可逐级关闭
- 三档画质(高清 / 标准 / 性能)+ 自动模式:按 DPR 与像素预算计算生效倍率,自动模式 5 s 超预算降档、15 s 有余量升档,手动档绝不静默变更
- 几何细节:布尔开孔(接口 / 散热槽)、`InstancedMesh` 批量小件、实体 3D 铜走线、芯片激光刻字、DrMOS/过孔/保险丝等制造级细节

**计算机原理动画**
- 键盘:74 键 US ANSI(19.05 mm 键距、1.5 mm 键程),单键可看橡胶穹顶形变与薄膜导通
- 屏幕:LCD 五层分解与 OLED 自发光对比、Framebuffer 逐行扫描、60/120 Hz 切换
- CPU:汇编模拟器(跟随镜头)、流水线指令流动、ALU 全加器逐位进位、寄存器组、缓存命中/未命中
- 存储:LPDDR 寻址、1T1C 存储单元充放电、NAND 页/块写入与回收
- 供电与散热:充电器 AC→DC 粒子流、电池卷芯离子迁移、风扇惯性与热管鳍片
- 板级:VRM、芯片组、无线网卡、音频 Codec、PMIC 时序、时钟树、EC 键盘矩阵、充电 IC、霍尔传感器
- 接口与线束:7 个真实接口插座(USB-C/TB4、HDMI、USB-A、耳麦、nano 锁孔)与风扇转子、热管、鳍片、eDP/WLAN/扬声器线束共 16 个部件

**设备模拟与移动端**
- 统一设备状态:负载、风扇角速度、SOC、充放电方向、刷新率集中为单例,由 30 Hz 固定步长时钟推进——掉帧不失真,切换节点不重置
- 电脑模式(`P`):3D 触控板与屏幕控制模拟光标,EmberOS 桌面(此电脑 / 记事本 / 设置 / 壁纸),键盘可真实敲字,中键滚轮可用
- 移动端:单指旋转 / 双指缩放平移、点按进入、竖屏自动取景、信息面板默认折叠、触屏自动限制画质上限

## 模块地图

```
笔记本电脑 (57 节点)
├─ 外部
│  ├─ 电源适配器        AC→DC 整流与开关变换
│  ├─ 键盘 ─ 单个按键   74 键 · 穹顶形变 · 薄膜导通
│  ├─ 触控板 · 摄像头 · 鼠标 · 转轴
│  └─ 显示屏(工作原理)  LCD 五层 / OLED / 刷新率
└─ 主机内部(拆装流程)
   ├─ 主板
   │  ├─ CPU ─ 流水线 ─ ALU ─ 晶体管 ─ 电子管(对照)
   │  │            ├─ 寄存器组
   │  │            └─ 缓存(命中/未命中)
   │  ├─ GPU ─ 光栅化管线 / 显示屏面板
   │  ├─ 内存 ─ 存储单元阵列 ─ 1T1C 单元
   │  ├─ VRM · BIOS ROM · 芯片组 · 无线网卡 · 音频 Codec
   │  └─ PMIC · 时钟树 · EC 键盘矩阵 · 充电 IC · 霍尔传感器
   ├─ 电池 ─ 卷芯内部
   ├─ 风扇与热管 · 扬声器 ─ 扬声器单元
   ├─ M.2 固态硬盘 ─ NAND 颗粒
   └─ 16 个细节部件:7 接口插座 / 2 风扇转子 / 鳍片组 / 热管冷头 / 5 线束连接器
```

## 操作

| 操作 | 说明 |
| --- | --- |
| 左键点击 | 聚焦部件;已聚焦时再点进入内部 |
| 左键拖拽 / 双指 | 旋转(含翻看底面) |
| 右键拖拽 / `WASD` `QE` | 平移视角 |
| 滚轮 / 双指捏合 | 缩放 |
| `1` `2` `3` `4` | 正面 / 45° / 俯视 / 特写 |
| `←` `→` `↑` `↓` | 切换同级模块 / 返回 / 进入 |
| `I` / `X` / `ESC` | 隔离 / 爆炸视图 / 逐级退出 |
| `L` | 合盖 / 开盖 |
| `P` | 电脑模式(屏幕与触控板控制光标,键盘打字) |

## 实现要点

- **场景树契约** — 每个节点是 `{ id, label, description, cameraDistance, model(), simulate(), views?, children }`。`model()` 懒加载,进入时在父模型里找 `name === id` 的 `Object3D` 作为入口,运镜三段式(拉远 → 俯冲 → 推进)后构建子模型并用 `disposeGroup` 释放父模型。
- **拾取消歧** — `pointermove` 射线只测入口标记,命中按"真实网格优先于命中盒 → 体积小优先 → 距离近优先"排序;触屏在 `pointerup` 按坐标补一次拾取。
- **共享状态与表现分离** — `core/deviceState.js` 单例持有连续量,`simulate` 按 1/30 s 固定步长积分,模型 `tick` 只读状态做表现;节点销毁重建不丢状态。
- **画质单一入口** — `core/quality.js` 统一算倍率与缓冲尺寸,renderer、composer(含 SSAO/Bloom 内部目标)、FXAA、相机 aspect 一次更新,不再各写各的。
- **程序化资源** — 键帽图例、屏幕桌面、丝印、标注牌全部由 Canvas 绘制;键帽用不透明图集(底色即键帽色)避免透明边缘侵蚀字符;重复小件走 `InstancedMesh`。
- **可回滚开关** — `core/renderConfig.js` 集中后期参数与 feature flags,`?fx=off` 一键直出。
- **错误自证** — tick / 拾取 / 构建异常写入 `window.__errs`,提示栏红字实时显示,不静默失败。

## 目录结构

```
index.html             入口:DOM 骨架(data-node 关联交互面板)、脚本加载顺序
style.css              UI 皮肤(响应式、触屏 media query、可折叠面板)
sceneTree.js           场景树:57 个节点的 id / 描述 / 机位 / model 工厂 / 子节点
sceneManager.js        导航状态机:栈式进入返回、运镜、拾取消歧、隔离/爆炸、
                       电脑模式、导览、画质、URL 同步、快捷键
controls.js            OrbitControls 封装(阻尼、触屏手势、俯仰限制)
serve.py               无缓存本地静态服务器
wrangler.toml          Cloudflare Pages 配置
audit.js               跨文件 LX.models.* 引用完整性检查
QUALITY_BASELINE.md    视觉与几何建模基线(所有阶段必须遵守)

data/
  deviceProfile.js     机型尺寸与装配骨架的单一数据源(含置信度标注)
  assemblyGraph.js     官方维修顺序的拆装流程图
  pcbLayout.js         主板分区 / 线束 / 器件台账
core/
  materials.js         PBR 材质库
  lighting.js          三点布光 + PMREM 环境(studio / neutral)
  postprocessing.js    EffectComposer 管线与自动降级
  quality.js           画质档位、像素预算、自动升降档
  renderConfig.js      后期参数与 feature flags
  deviceState.js       统一设备状态 + 固定步长模拟时钟
  csgUtils.js          楔形墙体真实开孔
  particleSystem.js    发光粒子系统(电流/热流/信号)
  instancedHelper.js   InstancedMesh 批量构建
  easing.js            缓动函数
ui/
  breadcrumb.js        面包屑
  infoPanel.js         信息面板 / 部件列表 / 规格 / 节点专属面板调度
  deviceControls.js    面板控件与持久设备状态的同步
models/                每个部件一个文件,只含自身几何、动画 tick 与交互 API
  laptop.js hinge.js
  io/                  keyboard touchpad speaker camera mouse portSockets
  mainboard/           motherboard vrm chipset wifiCard audioCodec
                       boardParts(5 个板级原理器件) boardDetail boardDetail2
  cpu/                 cpuPackage pipeline alu registers cache assemblySimulator
  memoryStorage/       ram ssd rom
  graphics/            gpu rasterPipeline display
  power/               battery charger
  cooling/             cooling(风扇 + 热管 + 鳍片)
  semiconductors/      transistor vacuumTube

docs/                  分轮升级规划、规格与验收报告(截图不入库)
tools/                 Playwright 验收脚本(capture / e2e / audit / overlap / perf)
```

## 本地运行

必须通过 HTTP 访问(Canvas 纹理与脚本加载不支持 `file://`),且需联网加载 CDN 上的 Three.js:

```bash
python serve.py        # 默认 http://127.0.0.1:8201,禁用缓存
```

常用调试参数:

| 参数 | 作用 |
| --- | --- |
| `?n=cpu&c=1,2,3&t=0,0,0` | 直达节点并恢复相机位置 / 目标 |
| `?x=0.6` | 爆炸程度(0~1) |
| `?q=0` / `1` / `2` / `auto` | 画质:高清 / 标准 / 性能 / 自动 |
| `?fx=off` / `?fx=bloom,fxaa` | 关闭整条后期链 / 白名单保留指定 pass |
| `?env=neutral` | 中性检查环境(验收用) |
| `?pick=1` | 拾取调试:提示栏显示光标下真实网格的名称 / 几何 / 颜色并描边 |

## 部署

`wrangler.toml` 把 `dist/` 设为发布目录。`dist/` 是源文件的静态拷贝、不入库,发布前需先同步当前文件,再执行:

```bash
npx wrangler pages deploy dist --project-name laptop-explorer
```

## 质量与验收

- `QUALITY_BASELINE.md`:几何与材质的硬性基线(禁止占位几何、开孔必须真实、重复小件用实例化)
- `node audit.js`:检查 `LX.models.*` 跨文件引用是否有未定义项
- `tools/`:基于 Playwright 的验收脚本,覆盖逐节点进入、悬停/遮挡、E2E 用例、器件计数与性能布局
- `docs/`:每轮的规格、验收报告与资料缺口记录(参考截图与基线图不入库)

## 说明

- 站内品牌为虚构 **Ember 14(EM1401)**:机身丝印、底盖标签、系统信息统一使用 Ember,不使用真实厂商商标;尺寸与配置参考 ThinkPad X1 Carbon Gen 11(21HM),不代表官方授权或隶属关系。
- 尺寸与规格尽量取官方数据;未取得的项(整机 MTM、主板料号、Wi-Fi 型号等)在 `data/deviceProfile.js` 与 `docs/round3/reference/` 中显式标注为照片推算或工程估算,不写成确定值。
- 需要支持 WebGL 的现代浏览器;移动端会自动降低画质上限。
