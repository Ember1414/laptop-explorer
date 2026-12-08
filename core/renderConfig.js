/* ============================================================
 * core/renderConfig.js — 渲染与后处理参数总表(阶段 0 地基)
 *
 * 升级原则「可回滚」:所有新增能力走 featureFlags,默认开启;
 *   ?fx=off            直出(关掉整条后期链,一键回退)
 *   ?fx=bloom          只留 Bloom
 *   ?fx=bloom,fxaa     白名单,只留列出的 pass
 * 升级原则「先地基后装饰」:显示管线的数值集中在此,
 * 后续材质/光照阶段只改这里与 core/materials.js,不再散落各文件。
 * 升级原则「最小侵入」:本文件不改任何行为,只提供开关与参数。
 * ============================================================ */
window.LX = window.LX || {};

(function () {
  /* ---------- 色彩管线(E08/颜色统一专项)----------
   * r147 默认 legacyMode=true:材质 hex 被当线性值直接用(不按 sRGB 解码),
   * 全站颜色整体偏亮 ~4.8×,近景塑料(键帽 0x2a303a)被"冲成灰白"。
   * 现关闭 legacy mode:hex 按 sRGB→linear 正确解码,渲染结果就是 hex 声称的颜色。
   * 配套:键盘图集 LinearEncoding 补偿 hack 改回 sRGBEncoding(models/io/keyboard.js)。
   * ?legacy=1 保留旧管线作回退对照(验收 A/B 用),确认稳定后可删除。 */
  if (THREE.ColorManagement) {
    THREE.ColorManagement.legacyMode =
      new URLSearchParams(window.location.search).get('legacy') === '1';
  }

  /* ---------- featureFlags ---------- */
  const ALL = ['ssao', 'bloom', 'fxaa', 'vignette'];
  // SSAO 默认关:r147 SSAOPass 逐像素随机采样天然带噪点(调参只能减轻),
  // 用户验收否决一切点状灰尘 → AO 层次改由 PCFSoft 阴影 + 材质 AO 贴图承担。
  // 需要时 ?fx=ssao 单独开启。
  // FXAA 默认关(Q2 消融证据):主 RT 已开 4x MSAA,几何边缘由硬件多重
  // 采样负责;叠加 FXAA 会把屏幕文字/键帽字符整体糊掉(同机位裁片见
  // docs/clarity/q0-baseline/ablate-*)。需要时 ?fx=fxaa 单独开启。
  const DEFAULT_OFF = ['ssao', 'fxaa'];
  const param = new URLSearchParams(window.location.search).get('fx');
  const post = { enabled: true };
  if (param === 'off') {
    post.enabled = false;
    ALL.forEach((k) => { post[k] = false; });
  } else if (param) {
    const allow = param.split(',').map((s) => s.trim());
    const known = allow.filter((s) => ALL.indexOf(s) >= 0);
    if (known.length === 0) {
      // 防污染:白名单里没有已知开关 → 回退默认(而不是全开)
      ALL.forEach((k) => { post[k] = DEFAULT_OFF.indexOf(k) < 0; });
    } else {
      ALL.forEach((k) => { post[k] = known.indexOf(k) >= 0; });
    }
  } else {
    ALL.forEach((k) => { post[k] = DEFAULT_OFF.indexOf(k) < 0; });
  }

  LX.flags = {
    postprocessing: post,
    /** 能力查询:总开关关闭时任何 pass 都视为关闭 */
    on(name) {
      if (name === 'postprocessing') return post.enabled;
      return post.enabled && post[name] === true;
    },
  };

  /* ---------- 显示管线参数(服务于升级清单 A) ---------- */
  LX.render = {
    // A:曝光 0.8 → 1.05 → 2.2。颜色统一专项(legacyMode=false)后 hex 按 sRGB
    //    正确解码,整体亮度降到旧观的 ~1/2.4(实测均值 8 vs 19.3/255);
    //    2.2 使整体亮度回到用户习惯水平,同时保留正确的颜色分离。
    //    (旧 4.8× 偏移是全色相统一漂移,曝光 2.2 是均匀标量提升,不会回到发白)
    exposure: 2.2,

    // D:相机垂直视角。50 度是广角(机身边缘外扩、廉价感的主因),
    //    35 度接近产品摄影的常用焦段;旧 cameraDistance 由 FOV_COMP 换算
    fov: 35,

    // A/Q2:Bloom 只收高光溢出。阈值随曝光 2.2 上调到 1.0:只让屏幕/LED/粒子
    //    这类真自发光越过,白色桌面文字与金属高光不产生光晕(C07)
    bloom: { strength: 0.35, radius: 0.3, threshold: 1.0 },

    // A:极轻暗角,把视线收回画面中心;0.12 只在四角压 ~12%,不改变整体亮度
    vignette: 0.12,

    // A:深灰径向渐变背景。纯黑没有反射参照,金属会被读成塑料;
    //    中心稍亮(背光墙),边缘压暗(画面收边)
    bg: { inner: 0x20262f, outer: 0x0b0e12 },

    // A:SSAO 半径按场景尺度(1 单位 = 10cm)给。r147 的 kernelRadius 是
    //    世界单位采样半径:设 4(=40cm)时每个采样点打到完全不同的深度,
    //    AO 退化为纯噪声 → 全屏"灰尘颗粒感"。0.45(≈4.5cm)缝隙 AO 明显且无噪点
    ssao: { kernelRadius: 0.45, minDistance: 0.002, maxDistance: 0.08 },

    // C:环境反射模糊度。0.03 ≈ 柔光箱边缘的柔度:
    //    太小会在铝面上留下硬边亮块,太大会把高光糊成一片灰
    env: { sigma: 0.03 },
  };
})();
