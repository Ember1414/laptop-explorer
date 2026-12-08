# Laptop Explorer

纯浏览器端的 Three.js 交互式 3D 应用:一台按真实 14 英寸超极本比例建模的笔记本,通过场景树逐层下钻(整机 → 主板 → CPU 裸片 → 流水线 → ALU → 晶体管,共 40+ 模块),每个模块带可操作的原理动画,用于计算机硬件组成原理学习。

## 功能

- 场景树导航:面包屑、层级指示、方向键切换同级/上级、"☰ 模块导航"全目录直达
- 精确拾取:真实网格命中优先于隐形命中盒,悬停高亮"指哪判哪";所有节点入口为真实几何标记
- 真实 15u 键盘:74 键 ANSI 布局、双字符键帽、电源键指示灯;3D 键帽可按压输入
- 电脑模式(P):坐姿全景视角,3D 触控板/屏幕控制模拟桌面光标,模拟 OS(记事本/此电脑/设置/虚拟键盘/壁纸)
- 原理动画:键盘穹顶形变与薄膜导通、触控板电场形变、扬声器正弦驱动、CMOS 逐行曝光、ADC/DAC 采样、充电器 AC→DC 粒子流、转轴力矩平衡、SSD NAND 写入/回收、RAM 寻址、流水线指令流动等
- 画质:PBR 材质 + 三点布光 + SSAO/Bloom 后处理,三档手动切换;触屏/小屏自动降档
- 统一设备状态:负载→风扇转速惯性、电量充放电积分、屏幕刷新率由固定步长模拟时钟驱动,跨节点切换不重置
- 移动端:单指旋转/双指缩放平移、点按进入、竖屏取景拉远、信息面板可折叠

## 文件结构

```
index.html              入口:DOM 骨架(交互面板 data-node 与节点 id 关联)、CDN 脚本加载顺序
style.css               UI 皮肤(响应式、触屏 media query、可折叠面板)
sceneTree.js            场景树:全部模块的 id/描述/相机距离/model 工厂/子节点
sceneManager.js         导航状态机:栈式进入/返回、运镜补间、拾取消歧、
                        电脑模式、触控板映射、导览、画质、WASD 平移
controls.js             OrbitControls 封装(平移、触屏手势)
serve.py                无缓存本地静态服务器
core/
  materials.js          PBR 材质库(alu/screenGlass/led/brushed/grain…)
  lighting.js           三点布光
  postprocessing.js     EffectComposer:Render → SSAO → Bloom → Gamma → FXAA,低帧率自动降级
  csgUtils.js           楔形墙体真实开孔(接口孔/散热槽)
  particleSystem.js     通用发光粒子系统(电流/热流/信号)
  instancedHelper.js    InstancedMesh 批量构建(键帽孔阵/引脚/存储单元)
  easing.js             缓动函数
  deviceState.js        M1:统一设备状态 + 固定步长模拟时钟(跨节点持久)
ui/
  breadcrumb.js         面包屑
  infoPanel.js          信息面板渲染 + 按 data-node 显示专属交互面板
  deviceControls.js     进入面板时把控件同步回持久设备状态
models/                 每个部件一个文件,只含自己的几何构建/动画 tick/交互 API
  laptop.js             整机(开盖唤醒、屏幕桌面绘制、接口内芯、内部探索入口)
  io/                   keyboard(15u 布局+字符贴图) touchpad speaker camera mouse
  mainboard/            motherboard(布线/走线/丝印) vrm chipset wifiCard audioCodec
  cpu/                  cpuPackage pipeline alu registers cache assemblySimulator
  memoryStorage/        ram ssd rom
  graphics/             gpu rasterPipeline display
  power/                battery charger
  cooling/              cooling(风扇+热管+鳍片)
  semiconductors/       transistor vacuumTube
```

## 实现方式

- **零构建**:全部脚本为原生 ES5 全局命名空间(`window.LX`),按依赖顺序以 `<script>` 加载;Three.js r147 及其示例模块走 CDN。无打包器、无 npm 依赖。
- **场景树驱动**:每个节点描述 `{ id, label, description, cameraDistance, model(), children }`。进入子节点时管理器在父模型中查找 `name === child.id` 的 Object3D 作为入口(附隐形命中盒补空隙),运镜三段式(拉远→俯冲→推进)后构建子模型、释放父模型(`disposeGroup`)。
- **拾取**:pointermove 射线只测入口标记;命中按"真实网格优先于命中盒、体积小优先、距离近优先"消歧;触屏点按在 pointerup 按坐标补一次拾取。
- **程序化纹理**:键帽字符、屏幕桌面、颗粒丝印等全部用 Canvas 绘制生成;键帽图例为每键一张不透明贴图(per-build 持有,避免 alphaTest 侵蚀与共享贴图被 dispose 后采样失效)。
- **动画系统**:统一 `addTween` 补间(墙钟推进)+ 每模型 `userData.tick(dt, modelTime)` 入场/持续动画;粒子/数据流用 instanced 粒子系统。
- **交互面板**:HTML 面板标记 `data-node="<id>"`,进入节点时自动显示;DOM 事件在 `models/cpu/assemblySimulator.js` 统一接线,通过 `window.__mgr` 校验当前节点后调用模型暴露的 `userData.api`。
- **设备状态(M1)**:`core/deviceState.js` 单例持有负载/风扇角速度/充放电方向/SOC/刷新率,由 `sceneManager` 每帧以固定 1/30s 步长推进(掉帧不失真、标签页恢复不跳变);模型 `tick` 只读状态做表现,节点销毁重建不丢状态;`reset()` 为实验重置,与"↺ 视角重置"互不影响。
- **错误自证**:tick/拾取异常写入 `window.__errs`,提示栏红字角标实时显示。

## 本地运行

需通过 HTTP 访问(Canvas 纹理与脚本加载不支持 file://):

```bash
python serve.py 8000
# 打开 http://127.0.0.1:8000
```
