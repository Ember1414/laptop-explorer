# 第四轮缺陷复现基线(六类问题 · 真实浏览器)

日期:2026-10-27 · 环境:Windows 11 · Chromium headless(Playwright 1.64)· 1440×900 · DPR1 · `http://127.0.0.1:8201`(serve.py)· WebGL:SwiftShader(软件渲染,帧率数据仅供相对对比)。
输入方式:`tools/r4-repro.cjs` 用真实导航/射线/teardown 控件驱动;旧报告只作定位,旧"通过"均已在本轮重跑。

原始数据:`docs/round4/qa/repro/repro.json`(改动前)、`docs/round4/qa/repro2/repro.json`(新增部件后复跑)。
截图（本地存档，未入库）：`docs/round4/qa/repro/r0-interior-open.png`、`r0-final.png`。

## 六类问题复现结果(改动前基线)

| ID | 用户可见症状 | 本轮复现方法 | 实测结果 | 状态 |
| --- | --- | --- | --- | --- |
| R4-D01 | 主板器件相互压叠或落位错乱 | 进入 interior,开盖后从世界 +y 向下打射线(CPU/DRAM/M.2/电池/风扇 5 点) | CPU 点命中顺序:`cooling`0.25 → `motherboard`0.20/0.187 → `cpu`0.175 → `pipeline`0.164 → `cooling`0.16。观察者先看到 PCB 焊接面,CPU 与冷头压在板背面 → 与真机(冷头→CPU→PCB)相反;DRAM 点还打到 `m2`0.179(相邻器件包围体交叠) | **已复现,根因确认**(元件面朝 +y 键盘侧,与 round3 ORIENTATION_AUDIT 一致);本轮未改朝向,见"遗留" |
| R4-D02 | 主板/冷却/电池/壳体层次不可信 | 读 4 个总成世界包围盒 + 射线 | motherboard y 0.121–0.236、cooling y 0.102–0.257,而内腔甲板面(interior-flipped)在 y≈0.128 —— 两组总成沿 y 跨度 11.5/15.5 mm,远超内腔可用高度,顶面穿透 C 壳平面 | **已复现**(高度链超内腔,round3 B14 已压到 10.6mm 仍差 1.3mm;冷头/热管跨板上下) |
| R4-D03 | 拆装/开合动画穿模 | teardown.next()×4 → reset(),逐状态采样 NaN/错位 | 5 个状态 0 个 NaN 坐标,step 0↔4 往返正常;但本轮只做了**端点**检查,完整路径 swept-volume 未做(见遗留) | 部分:端点正常、全程碰撞未测 |
| R4-D04 | 转动镜头时部件消失 | 3 个节点 360° 旋转采样统计 InstancedMesh frustumCulled | motherboard 46/46、keyboard 11/11、laptop 15/15 实例网格全部 `frustumCulled=false`,culled=0 → r3 修复有效,**未复现丢失** | 已验证不复发(keep) |
| R4-D05 | 操作卡顿、控件响应不一 | 3 节点帧统计 | laptop 4fps/246 calls、interior 4fps/81、motherboard 4fps/368 calls·56K tris(SwiftShader 软件渲染,绝对值不代表真机);主板 draw calls 偏高(151 网格+46 实例批次) | 已建立基线;真机 GPU 数据待测(设备缺口) |
| R4-D06 | 拆解层级少,内部缺可学结构 | 场景树清点 | 改动前 41 节点;内部子件粒度粗(插座无名、线束无名、风扇/热管/鳍片无独立入口) | **本轮已处理**:新增 16 个唯一子件 partId(见 parts/new-parts-register.csv),全树 57 节点 |

## 修复/动作记录

| 缺陷 | 本轮动作 | 证据 |
| --- | --- | --- |
| R4-D06 | 新增 `models/io/portSockets.js`(16 部件目录:3D 几何 + Canvas 结构/原理图 + 证据徽标);sceneTree 增加 16 个 portLeaf;为插座(motherboard mkRecept)、线束(wires)、风扇转子/热管/鳍片(cooling)、电池连接器、Kensington 内衬补真实具名标记 | `docs/round4/qa/newparts/newparts.json`:16/16 标记可寻址、0 构建失败、16/16 有图;57 节点全遍历 0 错误;真实点击 `laptop>interior>port-tb4-l1` 通过 |
| R4-D04 | 无需再改(复验通过,记录在案) | repro2 rotation 节 |
| R4-D01/D02 | **未在本轮修复**。正确路径已明确:给 `motherboard.build()` 加 `faceDown` 并逐件按 -y 重排(round3 ORIENTATION_AUDIT"下一步"),工作量大、需与冷却/电池/线束联动,本轮未冒险动装配 | 本文件射线证据 + ORIENTATION_AUDIT |

## 遗留(下一批最短路径)

1. R4-D01/D02:`faceDown` 构建 + 元件高度再压 1.3mm + 冷却/线束联动重排;修后复跑本探针,要求 CPU 点命中顺序为 冷头→CPU→PCB。
2. R4-D03:按 ROUND4_BOARD_ASSEMBLY_SPEC §6 做全程采样碰撞(0%..100% 步进 + 旋转件 OBB 精筛)。
3. R4-D05:真机 GPU(非 SwiftShader)帧时 P50/P95 + 拾取耗时;主板 151 网格有合批空间。
4. A08/A10/A11/A12/A16/A18/A19 未计入 15 项(资料不足:同板针脚/锁扣、风扇定子内部、风扇线定义),已在 new-parts-register.csv 标 `not-counted`。
