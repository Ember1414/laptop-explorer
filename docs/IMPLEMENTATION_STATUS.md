# 实施状态（IMPLEMENTATION_STATUS）

> 中断后从此文件继续。更新于 2026-11-07（第八轮：M1 统一设备状态实施完成；此前为 2026-10-25 第七轮 F6 主板合批）。
> 定位：本文是**按轮次追加的实施日志**。当前能力清单与对外说明以 [README](../README.md) 为准；两者冲突时以 README 与代码为准。
> 截图证据：`docs/samples`、`docs/baseline` 下的图因体积不入库（`.gitignore` 排除图片），文中路径仅作本地存档记录；需要复现时用 `tools/capture.cjs` 现场生成。
> 服务: `python serve.py 8201`（无缓存）；测试页: `http://127.0.0.1:8201/?n=laptop`（`?env=neutral` 中性检查环境）。
> 拆装流程入口: 进入"主机内部"节点 → 右上角"拆装流程"面板（⏭ 拆下一步 / ⏮ 上一步 / ↺ 复原）。

## 第一轮完成（F0–F2 样板）

### F0 参考与基线 ✅

- 参考机型选定并登记：**Lenovo ThinkPad X1 Carbon Gen 11 (21HM) 基础配置**。
  - `docs/reference-device.md`（尺寸表、配置单一来源、缺口清单）
  - `docs/reference-sources.md`（来源与置信度；PSREF 官方规格 + Notebookcheck/LaptopMedia 拆解）
- ~~品牌：保留虚构 "Ember 14"（EM1401），不复制 ThinkPad 商标/指点杆。~~ **已废弃（第三轮 R3-01）**：现按锁定机型复刻——机身与丝印使用 ThinkPad X1 Carbon Gen 11（21HM）字样作对照，键盘含 TrackPoint 红点与三键。本站为学习用复刻、非官方授权，见 [README](../README.md)。
- 基线截图（修改前）：`docs/baseline/baseline-laptop-45deg.png`、`baseline-interior.png`。
- 站内规格文案已按参考机型同步（60Hz IPS、57Wh、双风扇单热管、315.6×222.5×15.36、i7-1355U、LPDDR5-6400、110×65 触控板、1.5mm 键程）。

### F1 尺寸与装配骨架 ✅

- 新增 `data/deviceProfile.js`：全站唯一尺寸数据源（1u=100mm；机身/上盖/屏幕/键盘/触控板/接口/内部锚点，逐项标注 [official]/[photo]/[est]）。
- `models/laptop.js` 重做：
  - 屏幕有效区 301.55×188.47mm（旧 248×150）；盖厚 3.7mm（芯 2.6 + A 壳 1.1）；边框顶 10/侧 7/下巴 22mm；无外玻璃（IPS 防眩光面板），屏幕沉入开孔 0.8mm（孔壁真实深度）。
  - 屏幕总成恢复实体投影（旧版整体 noCastShadow 已去除；发光面/贴花单独排除）。
  - 底盖：真实壁厚 1.1mm + 双风扇进风槽（每侧 10 条真实透槽）+ 5 颗防丢十字螺丝（官方拆解数）。
  - C 壳：键帽井/触控板槽/扬声器孔阵（每侧 2×12 Ø3mm 真实透孔）全部 ExtrudeGeometry 开孔；孔下吸音布层。
  - 后墙：双排风格栅 ×2（对齐双风扇）；侧墙孔位改 X1C 官方布局（左：TB4×2/HDMI/USB-A，右：USB-A/3.5mm/锁孔）。
  - 接口内芯重建：USB-C 舌片+12 触点、USB-A 4 触点、HDMI 10 针、3.5mm 绝缘环+黄铜芯、Kensington 槽；孔内金属壳缘卷边（消除黑洞观感）。
  - 转轴 barrel 参数更新（±1.25/r3.5mm）。
- `models/io/keyboard.js`：键距 19.05mm、F/J 定位凸点、图例片补 roughnessMap（宽键发白已修）、键程 1.5mm（sceneManager pressKey）。
- `models/io/touchpad.js`：110×65mm（玻璃 1.09×0.64 对 1.10×0.65 开槽）。
- `models/io/speaker.js`：单元缩短 70mm 避开前墙。
- `models/power/battery.js`：230×70×5.5mm 槽位、封边法兰替代虚构排气阀、57Wh 标签。
- `sceneTree.js`：内部布局重排（主板居中横贯/电池前部/双风扇后缘/扬声器前角）、底盖改"拧螺丝→竖直抬起"拆卸路径（去铰链翻盖）、描述与规格表更新。
- `models/mainboard/*.js`：板深 136mm、双风扇缺口、CPU 居中 (0,-0.62)、M.2 右前、VRM/屏蔽罩/走线/丝印/安装孔全部同步新坐标；电池/风扇×2/扬声器×2 连接器对位内部线缆端点。
- `QUALITY_BASELINE.md`：强制随机扰动 → 制造对齐；新机默认干净；尺寸基准指向 deviceProfile。
- `core/materials.js`：默认 metalness 0.3 → 0.05（非金属不再泛金属响应）。

### F2 散热与样板 ✅（样板级）

- `models/cooling/cooling.js` 全部重写（参考 X1C G11 双风扇+单热管）：
  - 参数化弯曲叶片（后掠+外倾 BufferGeometry，26 片 ×2），蜗壳/风道/减震垫/固定螺丝；
  - 单根 8×2.5mm 压扁热管：圆角矩形截面沿 CatmullRom 扫掠（ExtrudeGeometry extrudePath），CPU 冷头+导热垫+四角螺丝；
  - 两侧 28 片鳍片堆；工质相变粒子沿真实管路循环（教学层保留）；负载→双风扇转速惯性 UI 保留。

## 四个质量样板（浏览器实测截图）

| 样板 | 文件 | 结论 |
| --- | --- | --- |
| 1 整机 45° | `docs/samples/sample1-laptop-45deg.png` | 通过：屏幕比例/键盘/触控板/扬声器透孔/接触阴影成立 |
| 2 侧面接口近景 | `docs/samples/sample2-side-ports.png` | 通过：孔位=官方布局、孔内壳缘+舌片+充电插头；TB4#2 斜视可见孔深 |
| 3 键盘近景 | `docs/samples/sample3-keyboard.png` | 通过：键帽顶面/侧壁/图例/间隙/F-J 定位点；宽键图例亮度差已修待复验 |
| 4 主板连接器近景 | `docs/samples/sample4-mb-connectors.png` | 基本通过：丝印/屏蔽罩/硅脂垫/散热管/风扇叶片清晰；连接器行构图待 F5 相机预设再收紧 |

## 已核实的数据来源分层

- 已核对实物数据：机身三围/重量/屏幕规格/电池容量/接口清单/底盖螺丝数（官方+实测拆解）。
- 照片推算：内部布局、边框宽度、脚垫/壁厚、电池外形、楔角。
- 工程估算：堵头工艺细节、卡扣具体形状。全部登记于 `docs/reference-device.md`。

## 第三轮完成（F3 + F5 核心）

### F3: 无线网卡板载化（对齐参考机型）
- `wifi.buildCard` 从可插 M.2 小卡改为 **CNVi 焊接形态**：BGA 封装 + 激光印字（LX-WiFi 6E）+ 2 个 IPEX 同轴天线座；旁边保留空置 M.2 2242 WWAN 位（插座+固定柱）。
- 馈线起点对齐 IPEX 座；节点描述同步（"板载焊接,不可插拔"）。

### F5: 拆装流程上线（核心交付）
- `data/assemblyGraph.js`：官方维修顺序 覆盖→断电池→散热→M.2，每步含要点说明与推荐机位。
- `sceneTree.js` `buildInteriorModel`：
  - 新增电池插头实体（插座上可拔起，含锁扣）；M.2 SSD 组命名 `m2-ssd` 作拆装句柄；
  - 拆装动画 = 目标偏移+逐帧指数趋近：插头垂直拔起翻转 / 散热模组整体后上方取出（路径避开电池主板）/ SSD 尾端翘起 20°+ 斜向抽出；
  - `userData.teardown` API：next/prev/reset，与爆炸视图、入场动画共存于合成 tick；
  - **复原无漂移已验证**：3 轮完整拆装循环后全部句柄归位（位置/旋转 0 偏差）。
- UI：`#teardown-panel`（data-node="interior"）步骤清单（✓/▶/○）+ 三按钮 + 上下文说明；assemblySimulator.js 集中接线。
- 证据：`docs/samples/teardown-step1-battery.png`、`teardown-step2-cooling.png`、`teardown-step3-cooling-ssd.png`。

## 第四轮完成（F4 机位系统 + F6 审计）

### F4: 六机位预设系统（全部浏览器验证）
- `sceneTree` 节点新增 `views` 数组：整机 6 机位（45°/正面/侧面接口/键盘/底面/俯视）、内部 3 机位（内部俯视/主板微距/接口内芯），pos/tgt 为验收截图的精确构图。
- `LX.viewPreset` 优先命中节点机位（精确飞行），否则回退通用取景；左下角按钮条按节点动态重建（通用 4 键 + 节点专属键）。
- 顶栏新增 🌗 环境切换（摄影环境 ↔ 检查环境，URL 参数驱动整页重建 PMREM）。
- 验证：点击"侧面接口"按钮一击到位（截图见会话记录），无报错。

### 用户反馈修正：底盖展示位让出视线
- 原悬浮位(y1.07/z-0.28)在低机位与俯视时挡住内部后半区 → 改为立在后上方(y1.55/z-0.95,倾角-0.30),并联动爆炸视图额外让位(+0.85y/-0.55z×k),避免与升起的爆炸主板重叠。低机位与"内部俯视"机位均已复验无遮挡。

### F6: 内存/释放审计（部分完成）
- **代码审计通过**：`disposeGroup`（sceneManager）递归释放 InstancedMesh 缓冲/几何/材质/非共享贴图；程序化共享贴图全部标记 `userData.shared` 不被误释放——泄漏防护机制在位。
- **实测受阻**：IAB 标签后台节流导致 RAF 悬挂，`renderer.info.memory` 计数在节流下不可用（几何未上传 GPU）；导航本身已验证健康（445 mesh 重建、无错误、无卡死）。
- **待办**：30 次循环 GPU 计数实测需在非节流环境（headed Chrome/CDP）执行；Heap 快照法作为备选。

### 用户反馈修正：主板悬停交互失效（命中盒矩阵陈旧 bug，影响全站）
- **症状**：主板上部分元件悬停无反应——射线归属实测全部落到 CPU（其命中盒 2.67×2.67,真实封装仅 0.35²）。
- **根因**：入口命中盒在节点入场缩放动画（0.6→1.0）中途创建，创建时模型 `matrixWorld` 未刷新，把未缩放的原始几何尺寸永久烘焙进命中盒；大命中盒互相重叠,小元件被完全遮蔽。
- **修复**：`preciseMeshBox` 建盒前强制 `updateWorldMatrix(true,true)` 并排除 isHitbox 自身。复验：7 个入口命中盒与真实几何逐轴一致,射线归属全部命中自身。此修复对全站所有节点的入口命中盒生效。

### 用户反馈修正 ②：整机根组冒用 'interior' 入口名（悬停吞没，影响整站首屏）
- **症状**：整机节点上键盘/触控板/充电器/鼠标/转轴悬停全部显示"主机内部"。
- **根因**:`laptop.js` 根组 `g.name='interior'` 与内部入口光环组同名——入口查找命中根组,整个机身 254+ 网格成为一个巨型代理,任何射线先被它截获。
- **修复**：根组改名 `laptop-root`,入口只保留 intMark 光环组(地面命中盘仍覆盖机身足迹,"点击机身任意处进入内部"体验不变)。8 点射线探针复验全部正确归属。
- 另:全部装饰 Sprite 已禁用射线(collectLabels 统一处理),提示牌不再遮挡其覆盖区的交互。

### F4 残余完成：多光向回归验证
- 主光三方位截图存档:`docs/samples/light-reg-back.png`(默认后上)/`light-reg-left.png`(正左,铝面长条高光迁移正确)/`light-reg-front.png`(前逆光,暗部不死黑、屏幕可读)。
- 顺带暴露 `LX.scene`(检查/回归脚本用)。
- 注:回归截图为 1280×720 视口(会话重载后默认),信息面板展开遮挡部分画面——正式回归可折叠面板 + 1920×1080 重拍。

### 用户反馈修正 ③：旋转看不到底部
- `controls.js` maxPolarAngle π×0.495 → π×0.93,允许视角越过地平线翻到机身下方仰视 D 壳;地面接影单面材质仰视自动剔除。复验截图 `docs/samples/bottom-view-check.png`(底面螺丝/贴纸/进风槽/脚垫可见)。

### F3 残余完成：风扇叶片真实厚度
- `blowerBladeGeometry` 由零厚度条带改为沿切向偏移 0.4mm 的闭合四面条带(压力面/吸力面/顶底缘),近景叶缘有真实厚度高光。复验截图 `docs/samples/fan-blade-thickness.png`。

### 下一轮实施计划:键盘合批(F6 最大优化点,当前 504 draw calls 中 ~180 来自 74 键×2 mesh)

> ✅ 已在第五轮完成,见下节。

## 第五轮完成（F6 键盘合批，全部浏览器验证）

### 键帽 InstancedMesh 分桶
- 74 键 ×(键帽+字符片)≈148 draw calls → **11 个键帽 InstancedMesh + 1 个图集字符片 InstancedMesh**（12 draw calls）。
- 键帽按几何尺寸分桶（0.95×0.55 F 行 13 键 / 0.95×0.95 主键区 46 键 / 1.45、1.70、1.95、2.20×2、2.60、2.70、1.30、1.10×4、6.35 空格各 1 桶），同尺寸共享 RoundedBoxGeometry；`instanceMatrix.setUsage(DynamicDrawUsage)`。
- **电源键保留普通 Mesh**（深色键帽 + LED 子件天然跟随按压）。
- **F/J 定位凸点**改为独立小件 + `data.extras` 登记，按压时随实例矩阵同步下沉（实例无法挂子件；r147 无 BufferGeometryUtils，未走几何合并）。
- `frustumCulled = false` 全部实例网格：r147 实例包围球按原始几何算，不关会在特定机位整体消失。
- 位姿数据存 `im.userData.keyInstances[i] = { keyId, x, baseY, z, extras, pressing }`。

### 字符片图集（1 张贴图替代 73 张）
- 73 键字符画进一张 9×9 网格 CanvasTexture（整机 128px 格 = 1152²，键盘节点 256px 格 = 2304²），格子边缘全是键帽底色，mipmap 渗色不可见；LinearEncoding 保留（r147 legacy 色彩约定）。
- 实例化字符片 = 单位平面 + 实例矩阵（位姿/旋转/缩放）+ 自定义 `aLegendUv` InstancedBufferAttribute（每实例 UV 偏移）；材质 `onBeforeCompile` 只偏移 map 采样（`vUv * atlasCell + vLegendUv`），grain roughnessMap 保持全片平铺。
- **关键教训（首次实现静默失效）**：`onBeforeCompile` 阶段 `shader.fragmentShader` 还是 `#include <...>` 占位符模板——必须替换占位符本身（`#include <map_fragment>`），不能替换展开后的 GLSL 片段（`texture2D( map, vUv )`）；症状为整张图集被压缩采样成键帽上的重复点阵。
- 字符片标 `userData.noOutline`（悬停轮廓不需要 73 个字符框）。

### sceneManager 适配（按压/轮廓契约不变）
- `pressKey(obj, instanceId)` 新增实例分支：改写实例矩阵（`makeTranslation`）+ extras 同步；普通 Mesh 分支（电源键）原样保留。两处 pointerdown 调用点传入 `kh.instanceId`。
- `buildOutline` 支持实例网格：逐实例 `世界阵 × 实例阵` 变换几何边；阈值计数按实例数计（口径不变）。此修复让整机节点悬停键盘入口时轮廓恢复完整键帽边线。
- `disposeGroup` 已有的 InstancedMesh 释放路径（`o.dispose()`）验证适用。

### 实测数据（IAB 1280×720，桌面 Chrome）
- **整机节点 draw calls 504 → 236**；triangles 93,352 与基线完全一致（几何无变化）；geometries 193 → 120；textures 99 → 27。
- 按压回归：`LX.onKeyPress` 对 Q/F/enter/pwr 全部触发（keyId 契约字段名从 `key` 统一为 `keyId`——首版字段名不一致导致契约静默断裂，已修）；下沉轨迹峰值 0.015 = 1.5mm 键程，inCubic/outCubic 缓动形状正确；回弹后 rest 与 baseY 差为 0（**零漂移**），pressing 标志正常释放；悬停"⌨ 点击按键试试"提示正常。
- 节点切换 4 次无错误；实例矩阵循环（buildOutline 路径）语义验证通过。
- 键盘节点特写截图：词键/双字符键/电源符号全部正确（`docs/samples/keyboard-batched-node.png`、`keyboard-batched-laptop.png`）。
- 键盘节点整体偏亮的观感为该节点布光的既有表现（同材质普通 Mesh A/B 对照亮度一致），与合批无关。

## 第六轮完成（F3 风扇曲率精修 + F6 主板合批评估 + F4 摄影基线冻结）

### F3 残余收尾：风扇叶片曲率精修 ✅
- `blowerBladeGeometry` 重写：径向 8 段 → **16 段**（后掠曲线平滑）、新增**弦向拱度** `camber·sin(πt)`（平板条带弯成翼型,两端精确回弦线）、**叶尖收薄**至 55%、**内外端面封口**（独立顶点避免法线平均;拱度两端为 0 保证封口共面;内端法线朝轴心/外端朝外,绕序已推证）。
- 顶缘外倾由线性改为 t^1.25 弧线。单叶片 64 → 132 三角形(26×2 叶共 ~6.9k,占场景 <8%)。
- 特写验收：叶片弧线连续无棱面、端面无黑口（`docs/samples/fan-blade-camber.png`）。
- 附:SSD 已是 2280(0.22×0.8)、WiFi 已板载化——F3 全部残余清零。

### F6:主板 draw call 合批评估（结论:需先做跨文件材质归并,单独立项）
- 实测（IAB 1280×720）:主板节点 **672 draw calls(全站最高)**,334 mesh,其中 **233 个独立 BoxGeometry**、58 Cylinder;已有 23 个 InstancedMesh(404 实例)。
- 233 个 Box 分 54 种尺寸/88 种材质:最大簇是 **89 个 1×1×1 单位盒**——全部位于带缩放的子系统组内(cpu ×0.22/gpu ×0.55/vrm…),颜色高度重复(#171a20/#1b1d22/#1f2329…)但由各文件内联创建。
- **结论**:InstancedMesh 单材质,不归并材质则每桶平均 2.6 mesh,合批收益趋零。路径 = ①各子模型小件改用共享材质表(按颜色/参数去重) → ②再按(几何,材质)分桶实例化。涉及 motherboard.js + boardDetail/boardDetail2 + cpuPackage/gpu 等子文件,与键盘合批同模式,单独立项实施。

### F4 收尾:摄影基线冻结存档 ✅
- 新增 `docs/PHOTOGRAPHY_BASELINE.md`:两套环境(studio/neutral)柔光箱布局表、三点光参数、renderConfig 显示管线快照、6+3 固定机位表、回归截图可复现步骤、样张索引。
- 参数唯一来源仍是 `core/lighting.js`/`core/renderConfig.js`/`sceneTree.js`;文档为快照,改动需同步。

## 第七轮完成（F6 主板合批实施，全部 A/B 浏览器验证）

### `LX.instanced.batchStatic(root, opts)` — 通用静态小件合批器（core/instancedHelper.js）
- 规则:把子树里"静态、不透明、小尺寸(≤0.16u)"的普通 Mesh 按 **(几何签名, 材质签名, 命名锚点)** 分桶重组为 InstancedMesh;桶 ≥3 才合。
- **命名锚点**:实例网格挂在最近的命名祖先组内(入口代理=命名组,sceneManager buildProxies),实例矩阵烘焙到锚点局部系 —— 射线归属/悬停入口映射与合批前完全一致;锚点缩放(cpu ×0.22/gpu ×0.55)不重复作用。
- **材质动画契约**:tick 只突变材质时(主板 MOSFET 闪烁/QLED POST),模型在 `root.userData.animatedMats` 声明材质对象;签名命中的网格不合批(保留独立 mesh,闪烁照常);**声明了 animatedMats 的 tick 不构成变换动画区**(未声明的 tick 仍整区排除)。主板已在 build 尾部声明 `[mats.mosfet, ...qledMats]`。
- 其余排除:实例化/SkinnedMesh/isHitbox/`userData.noBatch`(逃生口)/透明/非 Normal 混合/renderOrder≠0/teardown 祖先。
- 释放:仅移除**实际合批**的源网格,几何/材质按"剩余使用者"回收(非共享贴图一并释放,与 disposeGroup 同判定)。

### 首版两连 bug(均由 A/B 截图抓出,已修)
1. **小桶候选被静默删除**:首版移除循环把全部候选摘除,而 <minCount 的小桶(独立 canvas 贴图的 GDDR6 刻字平面 ×4 等 62 件)从未获得实例网格 → 近景直接缺字缺件。修复:仅移除实际合批的候选(keptSmall 保留)。
2. **根级材质 tick 排除全板**:主板 build 挂根级 tick(MOSFET/QLED,仅突变材质),tick-祖先判定把 303/334 全判入动画区,candidates=0。修复:即上面的 animatedMats 契约。

### sceneManager 适配
- **preciseMeshBox 实例感知**:r147 `Box3.setFromObject` 不展开实例矩阵 → 命中盒会缩水到原始几何;改为逐实例 `包围盒×世界阵` 展开。命中盒/取景(focusPart/enterChild)对合批网格恢复正确体积;整机节点键盘入口命中盒重新包含键帽(第五轮遗留的缩水一并修复)。

### 接线与数据
- `sceneTree` 主板节点模型工厂:`build()` 后调 `batchStatic`;`?nobatch=1` 或 `window.__noBatch` 跳过(A/B 回归对照;注意 sceneManager 会重写 URL,页内测试用 `__noBatch`)。
- 实测(IAB 1280×720):**全板广角 672 → 474(-29%),mbmacro 机位 521 → 395(-24%)**;334 → 235 mesh(25 桶 / 124 实例 / 62 小件保留);整机节点 236 不变(合批只接主板节点)。
- 回归:A/B 同机位截图**逐像素一致**(刻字/元件/走线全保留,`docs/samples/motherboard-batched.png`);MOSFET 闪烁正常;VRM 芯片 24/24 探针悬停全部正确归属 vrm 入口;laptop→motherboard→vrm 循环无错误。
- interior 节点不受影响(拆装 tick 挂在 interior 根组 → 自动排除,安全边界成立)。

## 第八轮完成（M1 统一设备状态，17 项自动验收 + 4 项真实指针回归全通过）

### `core/deviceState.js` — 持久状态 + 固定步长模拟时钟
- 单例状态: `cpuLoad` / `fanOmega` / `batteryMode` / `batterySOC` / `displayHz`；`get/set/subscribe/reset/fanRpm`。
- `step(dt)` 以固定 1/30s 步长推进模拟（风扇一阶惯性趋近负载目标、SOC 充电上行/放电随负载），单帧最多补 6 步并丢弃积压 → 掉帧不改结果、标签页恢复不跳变；连续量静默积分，只有 UI `set()` 触发订阅。
- `reset()` 为**实验重置**（恢复确定性起点），与"↺ 视角重置"互不覆盖；视图重置不清空运行状态。
- 不依赖 DOM / 相机 / 几何，模型 `tick` 只读状态做表现（UPGRADE_PLAN §5 代码边界）。

### 接入
- `sceneManager.animate`: 每帧 `LX.deviceState.step(dt)`（try/catch + `window.__errs`）；`toggleOverlays` 显示面板后调 `LX.ui.deviceControls.syncPanel(nodeId)` 把控件同步回当前状态。
- `models/cooling/cooling.js`: 负载与风扇角速度迁入状态；`tick` 只做叶片旋转/运动模糊/工质表现与 RPM 文案。
- `models/power/battery.js`: 充放电方向迁入状态；状态栏追加实时电量百分比。
- `models/graphics/display.js`: 刷新率迁入状态；重进节点按状态初始化扫描速度与 3D 标签，`setHz` 同步改写 3D 标签贴图。
- `ui/deviceControls.js`: 散热滑块回写 90%、display/screen 面板按状态重放 `setHz`。
- `index.html`: 注册 `core/deviceState.js` / `ui/deviceControls.js`。

### 修复（浏览器验收抓出）
- `display.js` 首版把 `DSH`/`hz` 的声明放在 `hzLabel` 之后 → **TDZ `ReferenceError` 导致整个 display 节点构建失败**（面板点击无效）。已把状态常量提到 `build()` 开头；`tools/m1-devicestate.cjs` 新增**全场景树 57 节点 model()/首帧 tick 构建审计**，此类构建期异常不再需要逐个点击才能发现。

### 验收证据
- `tools/m1-devicestate.cjs`（Playwright，17 项全 PASS）：负载 90%→风扇升到 30.6 rad/s；放电 SOC 下降、充电回升；散热→电池→散热往返后滑块仍 90%、转速保持 31.08 rad/s 不回怠速；120Hz 跨 display→cache→display 保持；固定步长重复推进误差 0；57 节点构建/tick 零异常；`window.__errs` 为空。
- `tools/e2e-cases.cjs U19a..U19d`（真实鼠标点击）4/4 PASS：cell、display 60/120Hz、keyswitch、batterycore 充放电面板。
- headless RAF 节流说明：模拟推进用 `deviceState.step(1/30)` 直接驱动，真实等待只用于导航/点击；`__pumpRAF(2)` 轻泵两帧刷新状态栏 DOM。
- 截图：`docs/samples/m1-cooling-persist.png`。

## 未完成项 / 下一步（按优先级）

1. **F6 推广与剩余**:batchStatic 可推广到其他重节点(vrm/gpu 子节点、interior 拆装修正后评估);30 次循环 GPU 计数实测(需非节流 headed Chrome/CDP);移动端验收。
2. **M3 运行实验**（UPGRADE_PLAN §7）:功率/热/电池联动模型，现在已有 M1 状态层与固定步长时钟作基础；规格面板与屏幕读数接同一份状态。
3. ~~M1 统一设备状态~~ ✅ 第八轮 · ~~键盘合批~~ ✅ 第五轮（504→236）· ~~风扇曲率~~ ✅ 第六轮 · ~~摄影基线~~ ✅ 第六轮 · ~~主板合批~~ ✅ 第七轮（672→474）。

## 第二轮完成（样板验证后的 F2 收尾 + F4/F6 起步）

### 装配碰撞链修复（关键）
- **主板减薄**：板体 5mm→1.2mm 视觉厚度（对齐规格 0.8mm PCB），板深 136→106mm（后缘与后墙内面平齐，消除穿墙）。
- **CPU 缩到真实比例**：scale 0.32→0.22（FCBGA 35mm 宽、总高 3.3mm，IHS 顶 0.089 不顶 C 壳底 0.102）。
- **散热/电池/扬声器落位**：FAN_Y 0.045、热管 PY 0.088（管顶 0.1005）、鳍片带 0.068、电池贴地板（y 0.039）、扬声器 y 0.030——全部内件顶面 ≤0.101。
- **键盘合盖间隙**：键帽顶 = C 壳面 0.116（合盖盖板底恰好擦过不穿插）；键程按压 1.5mm。
- 主板轮廓风扇缺口扩到 z=0（容纳蜗壳前缘）；板缘 edp 排线座等收回板内。

### F2 收尾三件
- 后墙排风格栅收窄到风道出口带（x ±0.90..1.15，8 槽），风道延长至后墙内面；底盖补风扇下方第二组进风槽位。
- A 面删除与蚀刻字标重叠的金属圆牌，只保留蚀刻字标（第三轮起为 "ThinkPad" 字标 + 红点 + 小字 "X1 Carbon"；早期 "Ember" 字标已废弃）。
- 键盘宽键图例亮度差修复（字符片补 grain roughnessMap），中性环境复验亮度一致。

### 白色污染根因修复（重要教训）
- `boardDetail/boardDetail2` 引用 `mats.shieldDark/via/trace` 等 22 个字段，主板 `mkMats()` 全部缺失 → `THREE.Mesh(geo, undefined)` 落到默认**白色材质**。已在 mkMats() 补齐全部字段（屏蔽罩/过孔/走线/LED/绝缘片等），内腔白色假件全部消除（对照 `docs/samples/interior-after-material-fix.png`）。
- M.2 固定螺丝原飘出板端 32mm（z -0.72 → -0.36）。

### F4 起步：两套光照环境
- `core/lighting.js` 支持 `?env=neutral`（中性检查室：均匀亮墙+顶光，验材料/颜色/间隙）与默认 `?env=studio`（产品摄影：暗室柔光箱），参数固定可回归。
- 验收截图：`docs/samples/neutral-env-check.png`（中性）、`sample1-laptop-45deg.png`（摄影）。

### F6 起步：性能基线（整机节点，1920×1080 DPR1，桌面 Chrome/IAB）
- **504 draw calls / 93,352 triangles / 193 geometries / 99 textures**。
- 三角形远低于预算（15-35 万）；draw calls 偏高（键盘 ~90 键独立 mesh ×2 是主因）→ F6 合批对象明确。
- 内腔 bounding box 膨胀确认为信息标签隐形命中盒（isHitbox，不可见、取景代码已跳过），不影响渲染。

### 样板证据更新
- `sample1-laptop-45deg.png`（最终版）、`sample2-side-ports.png`（卷边+舌片版）、`sample3-keyboard.png`、`sample4-mb-connectors.png`（LPDDR 微距，材质修复后）、`neutral-env-check.png`、`rear-vents-check.png`、`interior-after-material-fix.png`。

### 本轮追加完成（样板验证后）

- CPU 封装重做：LGA 触点环 → FCBGA（基板边缘焊球、IHS 环氧胶缝填角、刻字 LXC-1355U/SRG19 5.00GHZ）；掀盖动画保留为"结构解释"（焊接封装不可拆，教学揭示 die 用）。
- 转轴扭矩屏蔽罩改深色阳极氧化（aluDark），消除 45° 视角下的亮条。

## 复现验收操作

```js
// 浏览器控制台(或 evaluate):
window.__pumpRAF(300);                      // 推进入场动画(规避后台 RAF 节流)
window.__mgr.pointer.set(5,5);              // 清除悬停高亮
window.__cam.position.set(...);             // 设机位
window.__controls.target.set(...); window.__controls.update();
```
