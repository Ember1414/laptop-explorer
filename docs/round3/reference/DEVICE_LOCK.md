# DEVICE_LOCK — 第三轮锁定配置（ThinkPad X1 Carbon Gen 11 / 21HM）

日期：2026-10-25。状态：**部分锁定**。机型系列与 Machine Type 已锁定；具体 MTM、主板板号/FRU/revision、面板与 SSD 型号**未取得可引用证据**，按下表登记为未锁定，不用于宣称"同板精确复刻"。

## 1. 已锁定（可用于建模的确定项）

| 项 | 值 | 来源 | 置信度 | 站内使用处 |
| --- | --- | --- | --- | --- |
| 系列 / Machine Type | ThinkPad X1 Carbon Gen 11 / **21HM** | 用户指定 + PSREF 机型页 | A（机型级） | `data/deviceProfile.js` identity |
| 机身三围 | 315.6 × 222.5 × 15.36 mm（不含脚垫，后缘含转轴） | PSREF + 评测实测一致 | B | `PROFILE.body` |
| 重量 | 1.12 kg 起 | PSREF | B | 文案 |
| 屏幕规格（基础款） | 14.0" IPS **2240×1400** 16:10，300 nit，60 Hz，非触摸 | PSREF 基础配置 | B | `PROFILE.screen` |
| 处理器 | Intel Core **i7-1355U**（2P+8E / 12 线程 / 最高 5.0 GHz） | PSREF + Notebookcheck 专测 | B | `PROFILE.identity.cpu` |
| 内存 | 16 GB **LPDDR5-6400 板载焊接**，无插槽 | PSREF + 拆解文字 | B | `PROFILE.interior.memory` |
| 存储 | M.2 **2280** PCIe 4.0 ×4（评测机 WD SN810 2TB，非本站配置） | 拆解确认 | B（尺寸）/ 型号未锁定 | `PROFILE.interior.ssd` |
| 电池 | **57 Wh** 锂聚合物，螺丝固定 | PSREF + 拆解文字 | B | `PROFILE.interior.battery` |
| 充电 | USB-C **65 W**（20 V ⎓ 3.25 A） | PSREF | B | `models/power/charger.js` |
| 键盘 | 6 行、键距 19.05 mm、**键程 1.5 mm**、白色背光、TrackPoint | PSREF + 评测 | B | `models/io/keyboard.js` |
| 触控板 | **110 × 65 mm** 玻璃一体式 ClickPad | 官方规格 | B | `PROFILE.touchpad` |
| 摄像头 | FHD 1080p + 电子隐私开关（无物理挡片） | PSREF（G11 特性） | B | `models/io/camera.js` |
| 接口-左 | 2× Thunderbolt 4 (USB-C)、HDMI 2.0b、USB-A 3.2 Gen1 (Always-on) | PSREF + 用户指南 | B | `PROFILE.ports` |
| 接口-右 | USB-A 3.2 Gen1、3.5 mm 耳麦二合一、Kensington nano 锁孔 | PSREF + 用户指南 | B | `PROFILE.ports` |
| 散热构成（拓扑级） | **双小离心风扇 + 单根粗压扁热管 + 两侧鳍片 + 冷板** | LaptopMedia/Notebookcheck 拆解图文 | B（拓扑）/ C（尺寸） | `models/cooling/cooling.js` |
| 转轴 | 左右两只独立转轴，开合 0–180° | 拆解照片 | B（数量）/ C（内部） | `models/hinge.js` |

置信度定义沿用 `ROUND3_MASTER_PLAN.md` §5（A 工程资料 / B 同版本照片·手册 / C 推算 / D 通用经验）。

## 2. 未锁定（禁止据此宣称精确复刻，均在本轮继续查找）

| 项 | 现状 | 影响 | 处理 |
| --- | --- | --- | --- |
| 完整 MTM | **未取得**。仅知 21HM 为 Gen 11 的 Machine Type；本站不代表任何真实序列号 | 无法确认出厂组合 | 模型不印序列号；DEVICE_LOCK 只锁机型级 |
| 主板板号 / PCB revision / FRU | **未取得**。无同版本主板正反面高清、无 boardview/gerber | 主板只能做"未验证的结构近似"，不得写"精确复刻" | 见 `docs/round3/pcb/GAPS.md`；P0 未通过 |
| 面板型号（供应商/料号） | 未取得。只知 2240×1400 IPS 300nit | B 面层次、屏线只做通用结构 | 不宣称面板级复刻 |
| SSD 型号/容量 | 未锁定（评测机 SN810 2TB ≠ 本站） | M.2 标签与颗粒数不能照抄 | 使用无商标通用标签；颗粒数登记为示意 |
| 无线实现（焊接 vs M.2 2230） | 资料冲突：Notebookcheck 称焊接，部分渠道称 M.2 2230 卡 | 直接影响主板器件与天线座 | **登记冲突**；本轮按"板载焊接模组 + 2×IPEX + 空置 WWAN 位"制作，并在 `wifi` 节点文案标明冲突 |
| 电池电芯数与内部排布 | 无官方内部图 | 只能做包体外壳，芯数不宣称 | 节点文案标"外形按同类软包估算" |
| 转轴内部摩擦机构 | 无拆解图 | 只做示意 | `hinge` 节点保留"教学示意"身份 |
| 外壳表面处理细节（涂层/织纹密度） | 照片可辨"深黑、哑光、细织纹"，无数值 | 材质只能按照片近似 | 材质参数登记为 C 级 |
| 键盘地区版本 | 未锁定（本站用 US ANSI 无背光字符变体） | 印字语言 | 已在界面标注 US ANSI |

## 3. 不混用规则（来自 MASTER_PLAN §4.2）

1. 不混用 P 系列（1370P）与 U 系列（1355U）的主板布局与 VRM。
2. 不混用 21HM 与 21HE（后者为部分地区的同代型号）；本站仅用 21HM。
3. 不把 OLED 面板的层次、屏线、功耗写进 IPS 基础款。
4. 不带 WWAN 的空焊位不填件；SIM 卡槽不添加。
5. 型号未锁定的 SSD、面板不印具体厂商型号。

## 4. 站内展示身份声明

本站是**学习用三维复刻**，不是联想官方产品页。模型上的机型字样用于对照真实产品，不表示官方授权；主板上的位号为本项目内部编号（见 `docs/round3/pcb/PLACEMENT.md`），**不是**实物丝印，界面与本文档均如此标注。
