# 摄影基线（PHOTOGRAPHY_BASELINE）

> 冻结存档于 2026-10-25（F4 收尾）。参数唯一来源：`core/lighting.js`、`core/renderConfig.js`、`sceneTree.js` 的 `views` 数组。
> 本文档是回归验收的参数快照——若源文件改动，先更新此文档再跑回归，保证截图可复现。

## 1. 两套光照环境（`?env=` 驱动，`core/lighting.js`）

| 环境 | URL 参数 | 用途 |
| --- | --- | --- |
| 产品摄影 studio（默认） | （无参数） | 展示画面：暗室 + 有形状的柔光箱，金属长条高光 |
| 中性检查 neutral | `?env=neutral` | 验收颜色/几何/间隙/材料响应：均匀亮墙 + 顶光 |

### studio 环境参数（程序化 PMREM，0 外部资产）

| 元素 | 尺寸 (单位) | 位置 | 颜色×强度 |
| --- | --- | --- | --- |
| 暗室 | Box 44×26×44 | y+8 | 0x0b0f14 BackSide |
| 顶部大气光 | 24×24 | [0,20,0]↓ | 0xdfe9f5 × 0.85 |
| 主柔光箱（铝面长条高光来源） | 16×7 | [-16,12,9]↓ | 0xffffff × 7.0 |
| 补光（右后、偏冷） | 10×8 | [15,6,-8]↓ | 0xbcd4ff × 1.6 |
| 轮廓条（正后窄长） | 22×1.6 | [0,4.5,-18]↓ | 0xdceaff × 6.0 |
| 地面弱反光 | 26×26 | [0,0.2,0]↑ | 0x1a222c × 0.5 |

### neutral 环境参数

| 元素 | 尺寸 | 位置 | 颜色×强度 |
| --- | --- | --- | --- |
| 亮室 | Box 44×26×44 | y+8 | 0x8a9099 BackSide |
| 大面积顶光 | 40×40 | [0,20,0]↓ | 0xffffff × 0.85 |
| 均匀侧光 ×2 | 20×12 | [±18,8,0]↓ | 0xffffff × 0.45 |
| 灰地面 | 26×26 | [0,0.2,0]↑ | 0x6d747d × 0.5 |

### 三点光 + 舞台（两环境共用结构，数值按环境分支）

| 灯 | studio | neutral | 位置 | 备注 |
| --- | --- | --- | --- | --- |
| HemisphereLight | 0.22 | 0.22 | — | 0xcdd9e5/0x20242b，环境反射已供底光 |
| key（主光,带阴影） | 1.1 | 0.7 | [3,10,-7] / [0.5,10,-1] | 2048² shadow,box ±6,bias -0.0004,normalBias 0.02 |
| fill（补光） | 0.45 | 0.3 | [-6,3,8] | 0xfff4e0 暖 |
| rim（轮廓光） | 0.4 | 0.25 | [-9,2.5,-3] | 0x6ea8ff 冷蓝 |
| 接影地面 | ShadowMaterial 0.35 | 同 | y -0.015 | 60×60,仅阴影 |

PMREM 采样模糊：`LX.render.env.sigma = 0.03`（柔光箱边缘柔度）。

## 2. 显示管线参数（`core/renderConfig.js`，回归以源文件为准）

- 曝光 `exposure: 1.05`（ACES）· FOV `fov: 35`（产品摄影焦段）
- Bloom `{ strength: 0.6, radius: 0.4, threshold: 0.85 }`
- 暗角 `vignette: 0.12` · 背景 `bg: { inner: 0x20262f, outer: 0x0b0e12 }`
- SSAO（默认关，用户否决噪点）`{ kernelRadius: 0.45, minDistance: 0.002, maxDistance: 0.08 }`
- 后期开关：`?fx=off` 直出 / `?fx=bloom,fxaa` 白名单
- 主 RT：WebGL2 HalfFloat 4× MSAA；自适应降级（帧率<30 关 SSAO 降 DPR）

## 3. 固定机位（`sceneTree.js` views，`LX.viewPreset` 一击到位）

### 整机节点（6 机位）

| id | 标签 | pos | tgt |
| --- | --- | --- | --- |
| hero | 45° | [4.6, 2.6, 4.6] | [0, 0.05, 0] |
| front | 正面 | [0, 0.7, 5.2] | [0, 0.25, 0] |
| ports | 侧面接口 | [-2.4, 0.24, -0.3] | [-1.578, 0.065, -0.5] |
| keyboard | 键盘 | [0.7, 1.9, 0.75] | [0, 0.08, -0.2] |
| bottom | 底面 | [2.0, 0.16, 1.6] | [0, 0.03, 0.2] |
| top | 俯视 | [0.02, 5.4, 0.9] | [0, 0, 0] |

### 主机内部节点（3 机位）

| id | 标签 | pos | tgt |
| --- | --- | --- | --- |
| top | 内部俯视 | [1.9, 2.1, 2.2] | [0, 0, -0.15] |
| mbmacro | 主板微距 | [-1.0, 0.55, 0.75] | [-0.33, 0.09, 0.03] |
| ports | 接口内芯 | [-2.35, 0.22, -0.28] | [-1.578, 0.065, -0.5] |

## 4. 回归截图操作（可复现步骤）

```js
// 1) 打开 http://127.0.0.1:8201/?n=laptop（python serve.py 8201，无缓存头）
// 2) 页内推进入场动画 + 清悬停（后台 RAF 节流规避）
window.__pumpRAF(200); window.__mgr.pointer.set(5, 5);
// 3) 机位：点左侧机位按钮，或
LX.viewPreset('hero');            // 节点机位精确飞行
// 4) 抓帧（宿主截图 API 可能超时,用页内 toDataURL）
LX.renderer.domElement.toDataURL('image/png');
```

- 正式回归条件：1920×1080 视口、信息面板折叠（点面板右上 ▾）、中性/摄影两环境各拍一组。
- 悬停高亮会污染画面：截图前必须 `mgr.pointer.set(5,5)`。

## 5. 归档样张索引（docs/samples/）

| 样张 | 内容 |
| --- | --- |
| sample1-laptop-45deg.png | 整机 45°（hero 机位,样板 1） |
| sample2-side-ports.png | 侧面接口近景（卷边+舌片,样板 2） |
| sample3-keyboard.png | 键盘近景（样板 3） |
| sample4-mb-connectors.png | 主板连接器微距（样板 4） |
| keyboard-batched-laptop.png | 键盘机位（合批后） |
| keyboard-batched-node.png | 键盘节点特写（256px 图集,合批后） |
| fan-blade-camber.png | 叶轮曲率精修特写（16 段+拱度+端面封口） |
| fan-blade-thickness.png | 叶片厚度（第三轮,被 camber 版取代前） |
| neutral-env-check.png | 中性环境检查 |
| interior-after-material-fix.png | 内腔材质修复对照 |
