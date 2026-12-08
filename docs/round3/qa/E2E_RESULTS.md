# 端到端用例执行记录（U01–U26 当前覆盖）

环境：Windows 11 · Chromium(headless, Playwright 1.64) · 1440×900 · DPR 1 · `http://127.0.0.1:8201`(serve.py) · 2026-10-25。
输入方式：`page.mouse` 真实 pointermove/down/up、`page.keyboard`、真实点击面板按钮。**没有**用 `LX.*` 直调替代点击（仅节点遍历与状态读取用直调，已标注）。

| ID | 场景 | 执行 | 结果 | 证据 |
| --- | --- | --- | --- | --- |
| U01 | 首屏加载→开盖→观察→复位 | ✅ | 无 `__errs`；开盖后自动重取景，主体完整在安全区内 | `shots/b6-laptop.png` |
| U02 | 轻点/拖动区分 | ✅(部分) | 拖动不进入；点击键帽只按压不导航；双击键帽进入键盘节点 | `u02b-*` |
| U03 | 目录/部件列表/进入 | ✅ | 部件列表 `›` 用真实指针进入 keyboard；breadcrumb=笔记本>键盘 | `u03-keyboard-node.png` |
| U04 | screen/display 别名 | ✅ | 深链接 `?n=screen` / `?n=display` 各自直达，标签分别为「显示屏(工作原理)」「显示屏面板」，两节点网格数 163 / 贴图宽 352 **完全一致**（同资产），页内互切回 screen 正常，零错误 | `e2e-U04.png` |
| U05 | 主板→翻面→局部→总装 | ✅(部分) | 真实点击 `#mb-flip`：主板绕 x 翻转 180°，面板文案切换；翻面后 PCB 为纯阻焊背面 + "背面资料未取得"标牌（无同板资料，不做零件级核对）；再点翻回恢复元件面 | `b13-mb-front.png`、`b13-mb-back2.png` |
| U05b | 内部线束（eDP + WLAN） | ✅(几何) | `wires` 组 11 网格：eDP 扁平屏线 1 根（主板座→铰链→屏框内）、WLAN 馈线 2 根（IPEX→屏框顶部天线）；包围盒连续 z −2.95…0.35；"屏线与天线"视图自动移开主板/底盖后可目视核对 | `b13-wires-only.png`、`b13-wires-layer.png` |
| U06 | 透明/剖切/选件 | ⚠️ 部分 | **剖切/透明外壳控件未实现**（登记 D13）。已用现有「隔离 I」覆盖同类验收点：真实悬停电池 → 隔离后 388 个材质里 355 个被压到 0.34，关闭后逐材质比对 **388/388 完全还原、0 残留**，层级不变 | `e2e-U06.png` |
| U07 | 取底盖→断电→拆件→复原 | ✅ | `#td-next`×4 真实点击，step 0→4；`#td-reset` 回到 0；SSD 改为沿 -z 退出插座+抬 1.5mm，不再穿板/穿壳 | `u07-step0.png`、`u07-step4-ssd.png` |
| U07b | 底盖螺丝可见 | ✅ | 5 颗螺丝移到盖板外面（y=-0.0015），装配态即见；抬盖后随盖一起移走 | `u07-step0.png` |
| U07c | 拆盖三段动画 | ✅ | 点击后：螺丝旋 2.5 圈 → 抬 22mm → 前移 258mm 带 0.9° 侧倾；step=1、零错误 | `td-1-screws.png`、`td-2-lifting.png` |
| U04b | 聚焦压暗不再"吃掉"键盘 | ✅ | 压暗下限 0.34（原 0.12），聚焦时键盘仍可辨 | — |
| U15c | 键帽按压手感 | ✅ | 下压 55ms + outBack 回弹 240ms；采样：下沉 0.0150、压暗 0.45、字符同步 0.0150 | — |
| U03b | 主板→板载内存 | ✅ | 部件列表"板载内存 ›"真实点击 → `laptop>interior>motherboard>memory` | `mb-memory-node.png` |
| U08 | 拆 SSD→NAND→返回→装回 | ✅ | 真实点击 `#td-next`×4 → `teardown.step=4`；`#td-reset` → step=0；再点部件列表进 `m2`→`nand`，ESC×2 逐级返回 `laptop>interior` | `e2e-U08.png` |
| U09 | 动作中连点/取消/切页 | ✅ | 过渡中连点「触控板」「主机内部」→ 落在最后一次(`laptop>interior`)；下钻运镜中按 ESC → 动画收尾后回整机；模块导航搜索"主板"→`laptop>interior>motherboard` | `e2e-U09a~c.png` |
| U10 | 逆序复原比对 | ⚠️ 部分 | 复原后 step=0；未做坐标/BOM 数值比对 | — |
| U11 | 电脑模式屏幕点击 | ✅ | P→屏幕坐标点击"设置"图标：`settings:true`、focus=settings | `u11-pc-screen-click.png` |
| U12 | 窗口拖动 | ✅ | P 进电脑模式后，真实指针按在记事本标题栏上拖 90×46：窗口坐标 (490,66)→(580,112)，光标同步 | `e2e-U12.png` |
| U13 | 触控板相对移动 | ✅ | P 后按住板面拖动：光标按增量移动、抬起不跳位（E09 通路实测） | — |
| U14 | 指点杆 + 三键 | ✅ | 拖动帽 → 光标 +99/+13（增益 2.2）；右键出 3 项菜单、点空白关闭；中键拖动滚动记事本 | `u14-right-menu.png`、`u14-middle-scroll.png` |
| U15 | 真实键盘输入 | ✅ | `page.keyboard.type` 输入 11 行 → 记事本逐行显示、滚动条出现 | `u15-typing.png` |
| U15b | 3D 键帽按压（整机/PC/键盘节点） | ✅ | 真实点击 D / J：键帽下沉 0.0150、instanceColor 0.58、字符片同步下沉 0.0150；键盘节点内键帽现在也可按 | `kb-node-pressed.png`、`kb-crop-compare.png` |
| U16 | 合盖/睡眠/唤醒 | ✅ | `L`：角度 -1.735→0，sleep=true；再按 `L` 回 -1.745、sleep=false | `u16-closed-sleep.png`、`u16-open-wake.png` |
| U17 | 流水线汇编页 | ✅ | `#asm-run` → 状态「运行中」且寄存器真的动（`A=8 · ADD A, 3`）；`#asm-reset` → `A=0 B=0 D=0 · 已重置` | `e2e-U17.png` |
| U17b | ALU 全加器页 | ✅ | `#alu-a/#alu-b/#alu-cin` 逐个切换 → 状态浮标 `A=1 B=1 Cin=1 → Sum=1 Cout=1`，按钮文字同步 | `e2e-U17b.png` |
| U18 | 缓存对比页 | ✅ | `#cache-hit` → 「数据就在 L1，直达寄存器」；`#cache-miss` → 「L3→L2→L1 逐级搬运」 | `e2e-U18.png` |
| U18b | RAM 阵列页 | ✅ | `#ram-random` 随机地址；手动填 行12/列34 后 `#ram-select` → 状态浮标回写「行 12(00001100) · 列 34(00100010)」(D12 修复后) | `e2e-U18b.png` |
| U19a | DRAM 单元页 | ✅ | 放电 → 「电荷 4% · 存储值 0」；充电 → 「98% · 存储值 1」；刷新 → 回 93% | `e2e-U19a.png` |
| U19b | 显示扫描页 | ✅ | `#hz-120` → 标签 120 Hz；`#hz-60` → 60 Hz | `e2e-U19b.png` |
| U19c | 单个按键页 | ✅ | `#ks-press` → 键帽下沉、穹顶压扁、触点导通 + 浮标「按下 — 穹顶压扁到底，两层薄膜触点导通」；`#ks-release` → 「回弹中」(D11 修复后) | `ks-idle.png`/`ks-pressed.png`/`ks-released.png` |
| U19d | 电芯页 | ✅ | `#bat-charge` → 「充电中：正极→负极」；`#bat-discharge` → 「放电中：负极脱嵌回正极」 | `e2e-U19d.png` |
| U20 | 手动/自动画质、跨 DPR | ✅ | 真实点击 `#quality-btn`：高清(1.5)→标准(1)→性能(1)→自动(回高清)；手动"性能"档 4s 采样无静默变更；每次缓冲 = CSS×r（2160×1350 / 1440×900）；DPR=2 环境 r=2、缓冲 2880×1800 | `e2e-U20.png` |
| U21 | 阅读机位→桌面纹理→点击 | ✅ | 点「屏幕阅读」：面板自动折叠、屏占满舞台、纹理升到 3072；屏幕双击(聚焦→进入) → `laptop>screen`（过渡看门狗修复后不再超时） | `e2e-U21.png` |
| U22 | 当前/4K 导出→恢复 | ✅ | 导出 `3840×2400` PNG(5.75 MB)，恢复 2160×1350@DPR1.5 | `qa/4k/*.png`、`u22-4k-crop.png` |
| U23 | 面板收起/窄屏 | ✅(显示) | 390×844：整机完整居中（NDC 由 −1.42…1.37 收敛到画面内），顶栏两行不重叠，机位条单行 30px 可横滚，内部页拆装面板限高 40vh；拖动暂停拾取 | `audit-m-laptop.png`、`audit-m-interior.png` |
| U24 | 资源失败/降级 | ✅ | 资源面：66 个请求全是本地脚本，**零外部贴图**；人为 `WEBGL_lose_context.loseContext()` → 提示栏红字「GPU 上下文丢失,正在尝试恢复…」且 `__mgr.contextLost=true`、暂停渲染；`restoreContext()` 后自动恢复（calls=259、triangles 9.3 万），继续可导航（见 D14 修复） | `e2e-U24.png` |
| U25 | 36 节点全遍历 | ✅ | 36/36 节点逐个导航构建 + 把该节点面板上的按钮全部真实点一遍（共 35 次点击），零新增 `__errs`、无空场景节点 | `e2e-U25.png` |
| U26 | 长时运行/泄漏 | ✅ | 24 次节点循环（~1.5 分钟）：几何 176→峰值 395→回落到 11，贴图 33→峰值 38→26，程序数同步回落，`__errs` 恒为 0（无单调增长 = 无泄漏） | `e2e-U26.png` |

## U25 构建遍历（`LX.navigateTo` 直调，非点击）

| 节点 | 网格数 | 构建+取景 ms | 错误 |
| --- | --- | --- | --- |
| charger | 23 | 1857 | 0 |
| keyboard | 35 | 2137 | 0 |
| keyswitch | 23 | 2004 | 0 |
| touchpad | 9 | 1832 | 0 |
| camera | 8 | 1998 | 0 |
| screen | 163 | 1671 | 0 |
| mouse | 17 | 1978 | 0 |
| hinge | 42 | 1858 | 0 |
| interior | 380 | 3423 | 0 |
| motherboard | 170 | 2534 | 0 |
| vrm | 69 | 1723 | 0 |
| gpu | 16 | 1767 | 0 |
| raster | 22 | 1752 | 0 |
| display | 163 | 1072 | 0 |
| rom | 15 | 927 | 0 |
| chipset | 14 | 960 | 0 |
| wifi | 17 | 830 | 0 |
| codec | 4 | 837 | 0 |
| cpu | 15 | 1007 | 0 |
| pipeline | 14 | 879 | 0 |
| alu | 40 | 913 | 0 |
| transistor | 45 | 1364 | 0 |
| vacuumtube | 12 | 1098 | 0 |
| registers | 17 | 829 | 0 |
| cache | 11 | 825 | 0 |
| battery | 26 | 665 | 0 |
| batterycore | 11 | 1150 | 0 |
| cooling | 41 | 1128 | 0 |
| speaker | 15 | 876 | 0 |
| speakerdetail | 19 | 962 | 0 |
| m2 | 14 | 915 | 0 |
| nand | 18 | 685 | 0 |
| memory | 7 | 535 | 0 |
| ramarray | 10 | 2277 | 0 |
| cell | 10 | 785 | 0 |
| laptop | 10 | 2172 | 0 |

## 装配穿插抽查（静止姿态截图 + 数值）

| 检查对 | 允许关系 | 实测 | 结论 |
| --- | --- | --- | --- |
| lid.core × deck plate（合盖） | 面接触 y=0.116 | B 面 0.116，C 壳面 0.116 | 通过（此前穿入 2.6mm） |
| hinge barrels × A shell | 筒顶 ≤ 0.153 | 0.148 | 通过（此前穿出 24mm） |
| TrackPoint cap × keycap | 帽顶高于键帽面 | 0.148 vs 0.1155 | 通过 |
| 底盖 × 内腔件（安装态） | 底盖内面 0.026，最低件 0.030(扬声器) | 间隙 4mm | 通过 |
| 转轴 × 主板/电池 | 转轴在 z≈-1.10，主板后缘 z=-1.06 | 间隙约 40mm | 通过 |
| CPU 加强框 × 基板 | 框边在基板范围内 | 四段围框 | 通过（此前长出 2 根基板外长条） |

未做的动态检查：开合全行程连续采样、键盘按压全行程、线缆曲率与插头插拔路径。

## 本轮新增登记缺陷

| ID | 内容 |
| --- | --- |
| D8 | 主板节点没有"翻面"控件（旧版也没有）。U05 无法执行；需要新增翻面命令并让选择/来源跟随 |
| ~~D9~~ | ~~TrackPoint 三键与触控板在电脑模式下没有输入映射~~ → **已实现并实测**（杆拖动、左/中/右三键、触控板相对移动） |
| ~~D10~~ | ~~无头 SwiftShader 下帧时长 > 0.25s，补间按帧钳制被拉长 3–4 倍（按 P 后约 7s 才真正进入电脑模式）。真机不受影响，但低端设备会"过渡变慢"~~ → **已修复，见下节** |
| ~~D11~~ | ~~「单个按键」页 `#ks-press`/`#ks-release` 点了没反应：`keySwitchNode()` 里 `const api = {}` 定义了 press/release 却漏了 `g.userData.api = api`，装配层找不到入口；且 `#ks-status` 从未被任何代码写过~~ → **已修复** |
| ~~D12~~ | ~~「RAM 阵列」页手动填行/列后点「选中该单元」没有任何文字反馈（只有「随机」分支回写 `#ram-status`）~~ → **已修复** |
| D13 | **「剖切 / 透明外壳 / 选件」三件套没有实现**（spec U06 原文要求）：view-strip 只有「隔离 I / 爆炸 X」，没有外壳透明或剖切平面控件。本轮以「隔离压暗」覆盖了可验收的部分（压暗生效、关闭零残留），剖切本身未做 |
| ~~D14~~ | ~~未捕获的 window 异常 / Promise 拒绝不进 `__errs`；WebGL 上下文丢失（GPU 重置、显存不足）时 canvas 永久黑屏而 UI 仍可点，读作"页面卡死"~~ → **已修复**（全局 error/unhandledrejection 兜底 + `webglcontextlost/restored` 处理、丢上下文期间暂停渲染并在提示栏明示） |

## 2026-10-26 修复：部件入口 14 例失败 / D10

**现象**：`tools/audit-node-entry.cjs` 35 例里 14 例 `FAIL ... (no-entry-button)`；父节点五花八门（charger/keyboard/touchpad/screen/hinge/gpu/chipset/codec/registers/memory/cell/cooling/m2），且失败项的 `stackAfter` 常常停在上一次迭代进入的更深的节点。

**根因（三处叠加，都是"过渡期"问题，不是选择器或 DOM 结构）**

1. `updateTweens(rawDt)` 里 `rawDt = min(delta, 0.25)`。无头软件渲染只有 ~1.5fps（帧时长 0.66s），下钻流程 1.9s 的补间被拉成 5.6s，这段时间 `mgr.transitioning` 全锁。
2. `LX.navigateTo` / `enterChild` / `jumpTo` 在 `transitioning` 时 **直接 return**。审计脚本"准备"步骤的 `navigateTo(parent)` 正好落在上一次下钻的尾巴上 → 被丢弃 → 页面停在上一个节点，脚本按 `#part-list .part-row:nth-child(k)` 点到的行不存在，等待 12s 后报 `no-entry-button`；下一轮又踩同一个坑，形成 14 例连锁失败。
3. `LX.quality.frame(rawDt)` 喂的同样是钳制后的 dt，fps 被算成恒 ~4，`>24ms 持续 5s 降档` 永不触发 —— 低端机/软件渲染永远卡在"高清"档，越卡越慢。

**修复**

- `sceneManager.js` 主循环单独给补间一个墙钟钳制 `tweenDt = min(delta, 0.6)`（真机 60fps 行为不变；0.25→0.6 只在掉帧时生效）。
- 过渡期导航改为**排队**：`queueNav(id)` + `endTransition()` 统一收尾，过渡结束后补一次 teleport 导航，不再丢用户点击/脚本请求。
- 过渡看门狗：`transitioning` 为真但补间已清空超过 0.8s → 强制收尾解锁，杜绝永久锁死。
- 画质服务改喂墙钟 `tweenDt`：自动降档按规格真正生效（无头下 标准→性能，r 1.5→1，Bloom 自动关）。
- `.part-go` 对"眼睛关掉"的部件不再静默 return：先恢复可见再进入。

**验收结果**

- `node tools/audit-node-entry.cjs` → **35/35 PASS**，`pageErrors=0`，新增 `__errs` 合计 0（`node-entry-audit.json`）。
- 交互探针（新增 `tools/audit-node-entry.cjs` 内的等待策略）：隐藏部件可进入；过渡中连点两个部件落在**最后一次**请求上；面包屑返回整机；`.part-name` 点击仍是"定位"(state=focusPart) 不导航。
- 审计脚本本身也改了等待策略：不再用固定 `sleep`，改为等「过渡结束 && 栈顶==父节点 && 部件列表已渲染到目标行」，点击改用 Playwright 原生 `click({timeout:30000})`（低帧率下单次布局查询就要 0.5–1s，旧的手工 `boundingBox(4s)` 必然超时）。

## 2026-10-26 补测：U08/U09/U12/U17–U19/U21（`tools/e2e-cases.cjs`）

**结果：14/14 PASS**（`e2e-cases.json`，`pageErrors=0`，用例内新增 `__errs` 全为 0）。

| 用例 | 操作（全部真实指针/键盘） | 实测 |
| --- | --- | --- |
| U09a | 过渡中连点「触控板」+「主机内部」 | `laptop>interior`（落在最后一次请求） |
| U09b | 下钻运镜中按 ESC | 动画收尾后 `laptop` |
| U09c | 模块导航搜「主板」→ 点击 | `laptop>interior>motherboard` |
| U17 | `#asm-run` / `#asm-reset` | `A=8 · ADD A, 3` → `A=0 B=0 D=0 · 已重置` |
| U17b | `#alu-a` / `#alu-b` / `#alu-cin` | `A=1 B=1 Cin=1 → Sum=1 Cout=1` |
| U18 | `#cache-hit` / `#cache-miss` | 两段文案互斥，逐级搬运可见 |
| U18b | `#ram-random` / 手填 12,34 + `#ram-select` | 随机地址 → 手动地址覆盖成功 |
| U19a | `#cell-discharge` / `#cell-charge` / `#cell-refresh` | 4% 值 0 → 98% 值 1 → 93% |
| U19b | `#hz-120` / `#hz-60` | 120 Hz / 60 Hz |
| U19c | `#ks-press` / `#ks-release` | 按下（触点导通）→ 回弹中 |
| U19d | `#bat-charge` / `#bat-discharge` | 充电中 / 放电中 |
| U08 | `#td-next`×4 → `#td-reset` → `m2` → `nand` → ESC×2 | step 4 → 0，栈 `laptop>interior>m2>nand` → `laptop>interior` |
| U12 | P → 拖记事本标题栏 | 窗口 (490,66)→(580,112) |
| U21 | 阅读机位 → 屏幕双击 | 纹理 3072 → `laptop>screen` |

**低帧率下的一类"点击丢失"**（不是页面 bug，但要写进脚本约定）：headless 约 1.5–3fps 时，Playwright 的「命中检测 → 派发」之间页面可能正好重排（面板描述文字换行导致按钮位移），首次点击会静默落空。脚本统一改成 `clickUntil(选择器, 判定, 最多 3 次)`：点一次 + 读一次状态，不成立再点。真机 60fps 下这个窗口只有一帧，基本不会触发。

## 2026-10-26 补测（第二批）：U04 / U06 / U20 / U24 / U25 / U26

`tools/e2e-cases.cjs` 现在共 **20 条**，台账 `e2e-cases.json`：**20/20 PASS**（子集重跑会自动与旧台账合并，保证一条用例一行）。

| 用例 | 操作 | 实测 |
| --- | --- | --- |
| U04 | 深链接 `?n=screen` → `?n=display` → 页内切回 | 两节点同资产（163 网格 / 贴图 352），标签不同，零错误 |
| U06 | 悬停电池 → `#isolate-btn` ×2 | 355 个材质压到 0.34 → 关闭后 388/388 逐材质还原，0 残留 |
| U20 | `#quality-btn` ×4 + DPR=2 上下文 | 高清1.5→标准1→性能1→自动1.5；手档 4s 不被改；DPR2 → 2880×1800 |
| U24 | `loseContext()` → `restoreContext()` | 丢失：红字提示 + 暂停渲染；恢复：calls=259 继续可导航 |
| U25 | 36 节点逐构建 + 面板按钮全点（35 次） | 零新增 `__errs`，无空场景 |
| U26 | 8 节点 ×3 轮循环（~1.5min） | 几何 176→峰值 395→11；贴图 33→38→26（无单调增长） |

**顺带修的 D14（U24 暴露出来）**

- 全局 `error` / `unhandledrejection` 兜底写进 `window.__errs` —— 之前未捕获异常既不进数组也不亮提示栏红字，与"任何异常都要看得见"的验收约定相悖。
- `webglcontextlost` / `webglcontextrestored`：丢失时 `preventDefault()`（否则浏览器永不恢复）+ `mgr.contextLost` 标记 + 暂停渲染 + 提示栏明示；恢复时重建画质尺寸后继续。旧实现这里是空白，GPU 一抖就永久黑屏。
