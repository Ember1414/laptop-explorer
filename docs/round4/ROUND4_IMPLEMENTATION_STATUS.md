# 第四轮实施状态(ThinkPad X1 Carbon Gen 11 / 21HM)

> 版本:2026-10-27 · 工作区未提交修改全部保留(git status 见下)· 本文只记录**实际做了并经浏览器验证**的内容。
> 证据说明:JSON/CSV 证据(`qa/`、`parts/`)已随仓库提交,可直接打开;`*.png` 截图因体积不入库,文中截图路径为本地存档,需要时用 `tools/capture.cjs` 复现。

## 0. 一句话结论

本轮完成了 R4.0(六类问题真实浏览器复现基线)、R4.1(部件台账与去重)、R4.6(**16 个唯一新增部件**通过模型/安装位/解析/结构原理图/交互验收),并复验了 R4-D04(视角丢件已修、不复发)。**R4-D01/D02(主板朝向与高度链)与 R4-D03(全程碰撞)未在本轮修复**,根因与最短路径已登记;R4 未整体完成,不宣布"第四轮完成"。

## 1. 工作区保护

`git status --short` 于开工时记录:27 个已跟踪文件修改(M)+ 9 个未跟踪文件/目录(??,含 docs/、tools/、core/quality.js 等)。**本轮未回滚、未覆盖任何既有修改**;新证据全部写入 `docs/round4/`,新代码只新增文件或做最小侵入编辑(见 §3)。

## 2. R4.0 基线与复现(完成)

- 运行方式:`python serve.py 8201` → `http://127.0.0.1:8201/index.html`。
- 探针:`tools/r4-repro.cjs`(真实导航 + 射线采样 + teardown 驱动 + 旋转统计 + 帧统计),结果 `docs/round4/qa/repro/repro.json`。
- 六类问题逐项复现结果见 `docs/round4/defects/REPRODUCTIONS.md`。要点:
  - **D01/D02 已复现**:射线顺序证明元件面朝 +y(装反);motherboard/cooling 包围盒超内腔高度。
  - **D04 未复发**:全部 InstancedMesh `frustumCulled=false`(r3 修复),360° 旋转 0 丢失。
  - **D05 基线**:SwiftShader 下 4fps;主板 368 draw calls / 151 网格(优化空间登记)。
- 退出 G0:每个用户报告至少一条可复现路径 ✔;D03 的"全程碰撞"登记为无法用端点检查替代(未通过,不关闭)。

## 3. R4.1 台账与去重(完成)

- `docs/round4/parts/part-ledger.csv`:47 行,覆盖外壳 A/B/C/D+内腔、主板正反面、CPU/板载内存/VRM/接口/无线/电池/散热(风扇转子×2/热管/鳍片)/SSD/屏幕/摄像头/转轴/键盘/触控板/扬声器/线束/螺丝/屏蔽罩/安装孔,含证据等级与不确定性列。
- 去重约束落实:新增件不与现有 41 节点重复(见 §4);PMIC/时钟/EC/充电 IC/霍尔 5 个教学节点原样保留、不重复计数。
- 坐标契约沿用 `data/deviceProfile.js`(1 单位=100mm,x 右/z 前/y 上;interior 翻面 inner.rotation.z=PI)。

## 4. R4.6 新增 16 个部件(完成,超过 15 项门槛)

新文件 `models/io/portSockets.js`:数据驱动目录,每部件含 ①安装态 3D 几何 ②Canvas 结构/原理图(右上角盖 **标准原理/设备结构/待核实** 证据徽标)③解析文案(sceneTree 描述)④可旋转详情视图(部分带 tick 动画)。

| # | partId | 名称 | 候选 | 真实标记位置 |
| --- | --- | --- | --- | --- |
| 1 | port-tb4-l1 | 左 USB-C/TB4 插座 #1 | A01 | motherboard local(-1.44,-0.29) |
| 2 | port-tb4-l2 | 左 USB-C/TB4 插座 #2 | A02 | motherboard local(-1.44,-0.03) |
| 3 | port-hdmi | HDMI 插座 | A03 | motherboard local(-1.44,0.29) |
| 4 | port-usba-l | 左 USB-A 插座 | A04 | motherboard local(-1.44,0.59) |
| 5 | port-usba-r | 右 USB-A 插座 | A05 | motherboard local(1.44,-0.19) |
| 6 | port-jack | 3.5mm 耳麦插座 | A06 | motherboard local(1.44,0.25) |
| 7 | port-kensington | Kensington nano 锁孔内衬 | A07 | interior 右墙(1.528,0.065,0.55) |
| 8 | fan-rotor-l | 左风扇转子/叶轮 | A15 | cooling local(-1.02,-0.84) |
| 9 | fan-rotor-r | 右风扇转子/叶轮 | A17 | cooling local(1.02,-0.84) |
| 10 | fin-stack | 散热鳍片组×2 | 备用 | cooling local y0.068 z-0.88 |
| 11 | heatpipe | 热管与冷头 | 备用 | cooling local PY=0.088 |
| 12 | cable-wlan-main | WLAN 主天线同轴 | A13 | wires 内 IPEX→左屏框天线 |
| 13 | cable-wlan-aux | WLAN 辅天线同轴 | A14 | wires 内 IPEX→右屏框天线 |
| 14 | cable-edp | eDP 屏幕排线 | A09 | wires 内 eDP 座→铰链→屏 |
| 15 | conn-battery | 电池连接器 | B14 | interior 局部(-0.42,0.069,0.02) |
| 16 | cable-speaker | 扬声器线束 | A20 | wires 内左右两股 |

登记:`docs/round4/parts/new-parts-register.csv`(统计:候选 20,重复剔除 0,资料不足排除 6 项→A08/A10/A11/A12/A16/A18/A19 标 not-counted,**verified 16**)。

## 5. 本轮代码变更清单(最小侵入)

| 文件 | 变更 |
| --- | --- |
| `models/io/portSockets.js` | **新增**:16 部件目录 + 3D 几何 + Canvas 图解工厂 |
| `index.html` | +1 行:加载 portSockets.js(boardParts 之后、sceneTree 之前) |
| `sceneTree.js` | +`portLeaf()` 工厂;interior.children 追加 16 个叶子;为 eDP/WLAN×2/扬声器线束包具名组;`battery-plug`→`conn-battery`(teardown 用对象引用,不受影响);新增 Kensington 内衬标记 |
| `models/mainboard/motherboard.js` | `mkRecept` 增加 name 参数,5 插座+耳麦包成具名组(几何/位置零变化) |
| `models/cooling/cooling.js` | 叶轮按左右具名、鳍片组/热管具名(几何零变化) |
| `tools/r4-repro.cjs`、`tools/r4-newparts.cjs`、`tools/actions-r4walk.json`、`tools/actions-r4click.json` | **新增**:验收探针 |

## 6. 验证记录(同一版本、1440×900、DPR1、真实浏览器)

| 用例 | 方法 | 结果 | 证据 |
| --- | --- | --- | --- |
| 57 节点全遍历(41 旧 + 16 新) | `LX.navigateTo` 逐个构建,记录网格数/耗时/错误 | **57/57,0 错误,无空场景** | `docs/round4/qa/repro2/repro.json`、capture walk 输出 |
| 16 部件标记可寻址 | interior 内 `getObjectByName` + 包围盒 | **16/16 found,0 MISSING** | `docs/round4/qa/newparts/newparts.json` |
| 16 部件详情构建 + 图解 | 逐个进入详情,统计网格/实例/图解纹理 | 0 构建失败,16/16 有 Canvas 图解 | 同上 |
| 真实点击链 | 模块导航→interior→部件列表第 6 行"›"→进入 | `laptop>interior>port-tb4-l1`,0 错误 | `docs/round4/qa/click-tb4.png` |
| 全站入口回归(真实指针点击部件列表) | 复用 `tools/audit-node-entry.cjs`(自动覆盖全部节点含 16 新部件) | **56/56 PASS,0 fail,pageErrors=0** | `docs/round4/qa/node-entry-audit-r4.json` |
| R4-D03 拆装全程扫掠 | `tools/r4-collision.cjs`:四段拆装沿路径采样移动件世界 AABB 对静态件精筛 | 无 >4mm 未分类穿透;电池插头/散热/SSD 的 2–4mm 交叠为**合法接触**(插座就位/TIM 贴合/SSD 入槽),且随移动不增长 → 动画自身无新穿模;持续交叠源于 D02(主板整体过高/装反) | `docs/round4/qa/collision.json` |
| R4-D05 性能基线 | `tools/r4-perf-layout.cjs`:3 节点 draw calls/tri/batchStats | laptop 259calls/9.3 万tri、interior 98calls、**motherboard 389calls/5.6 万tri**,batchStatic 已合批 153 件(24 桶);SwiftShader 4fps 为环境上限(真机 GPU 未测) | `docs/round4/qa/perf-layout.json` |
| R4-U09 窄屏/DPR2 | 390×844 DPR2 首屏构图自检 | 0 错误;自动档正确上限「标准」r=1.5、缓冲 585×1266;主体 NDC y −0.47..0.54 居中,横向 −1.39..1.30(整机含开盖屏幕超宽,纵向完整) | `docs/round4/qa/narrow-dpr2.png` |
| 拆装往返 | teardown next×4 + reset | step 0↔4 正常,0 NaN | repro.json teardown 节 |
| 旋转丢件复验 | 3 节点 360° 实例剔除统计 | culled=0,不复发 | repro.json rotation 节 |
| 视觉抽查 | 详情截图 | 插座/热管等 3D+图解同框,徽标可读 | `docs/round4/qa/newparts/*.png` |

未执行/未验证:触屏真机、4K 导出回归、30 分钟长跑、真机 GPU 帧时、拆装全程碰撞、多 DPR。

## 7. 失败/缺口(如实登记)

| 项 | 状态 | 下一步 |
| --- | --- | --- |
| R4-D01 主板器件朝向/错位 | **未修复**(射线证据在案) | `motherboard.build({faceDown:true})` + 逐件 -y 重排 + 冷却/线束联动;修后复跑 r4-repro 要求命中顺序 冷头→CPU→PCB |
| R4-D02 高度链超内腔 | **未修复**(总成跨度 11.5/15.5mm > 9.3mm 内腔) | 元件高度再压 1.3mm;按 BOARD_ASSEMBLY_SPEC §4 剖面校准 |
| R4-D03 全程动画碰撞 | **工具已建、结论已出**:动画自身无 >4mm 新穿模;持续交叠根因是 D02(见 §6) | D02 修复后复跑 `r4-collision.cjs`,并要求旋转件 OBB 精筛替换 AABB broadphase |
| R4-D05 性能 | 基线已记录(389calls/合批153件);真机 GPU 未测 | 真机 GPU 帧时 P50/P95;主板 156 网格中 VRM 大件有合批空间但需保画质 |
| 部件 A08/A10–A12/A16/A18/A19 | 未计入(资料不足,不编造) | 取得同板针脚/锁扣、风扇 FRU、线束定义后再计 |
| 触屏真机 / 4K / 长跑 | 未验证 | R4.7 补 |

## 8. 退出判定

按任务书结束条件:六类问题闭环(D01/D02/D03 未闭环)→ **Round 4 未完成**。已通过范围:R4.0、R4.1、R4.6(16/15)、D04 复验;剩余阻断与最短路径如 §7。
