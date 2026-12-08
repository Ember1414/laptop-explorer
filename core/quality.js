/* ============================================================
 * core/quality.js — 唯一画质/尺寸服务(第二轮 Q1,spec 4.2–4.4)
 *
 * 职责:
 *  1. 档位倍率统一计算,同设备单调递增:
 *       高清 min(max(d,1.5),2) / 标准 min(d,1.5) / 性能 min(d,1),
 *     再受"像素预算上限"与"硬件纹理上限"约束(DPR 1 时高/中/低 =
 *     1.5/1/1,不再是旧的 1/1.5/1.25 逆序)。
 *  2. 唯一尺寸入口 applySize():renderer、composer(含 SSAO/Bloom
 *     内部目标)、FXAA 参数、相机 aspect 一次更新,不再各写各的。
 *  3. 手动/自动分离:手动档绝不静默变更;自动模式带预热(跳过着
 *     色器编译窗口)、5s 超预算降档、15s 余量升档、10s 冷却回差;
 *     过渡动画/导出/后台不采样。所有降档都会同步按钮文字。
 *  4. 诊断:LX.quality.diag() 输出视口/DPR/生效倍率/各级缓冲尺寸,
 *     供验收证据(C01/C02)与调试视图使用。
 * ============================================================ */
window.LX = window.LX || {};
LX.quality = (function () {
  'use strict';
  // 索引与旧版 URL/调用兼容:0=高(默认) 1=中 2=低;实际倍率随索引单调不增
  const TIERS = [
    { name: '高清', rReq: (d) => Math.min(Math.max(d, 1.5), 2), cap: 16.8e6 },
    { name: '标准', rReq: (d) => Math.min(d, 1.5), cap: 8.4e6 },
    { name: '性能', rReq: (d) => Math.min(d, 1), cap: 4.2e6 },
  ];
  // 自动策略试制参数(spec 4.3):预热 4s,>24ms 持续 5s 降档,
  // <12ms 持续 15s 升档,切档冷却 10s;调校依据记录在实施状态文档
  const AUTO = { warmup: 4, overMs: 24, overFor: 5, upMs: 12, upFor: 15, cooldown: 10 };

  let api = null;        // { renderer, post, camera, onLabel }
  let mode = 'auto';     // 'auto' | 'manual'
  let tier = 0;          // 当前生效档(0 高清 / 1 标准 / 2 性能)
  let ceiling = 0;       // 自动模式允许的最高档(移动端 = 1 标准)
  let busy = false;      // 高清导出等重负载期间暂停自动采样
  let maxDim = 4096;
  const size = { w: 1, h: 1, r: 1, bufW: 1, bufH: 1 };

  let warm = 0, overT = 0, upT = 0, cool = 0;
  let fpsAcc = 0, fpsN = 0, fps = 60; // 0.5s 窗口的瞬时平均
  let dprCheck = 0, lastDpr = 0;

  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

  /** spec 4.2 统一算式:r = min(r_req, √(P/(Cw·Ch)), maxDim/max(Cw,Ch)) */
  function computeR(idx, w, h, d) {
    const t = TIERS[idx];
    let r = t.rReq(d);
    const px = w * h;
    if (px > 0) r = Math.min(r, Math.sqrt(t.cap / px)); // 零尺寸不进除法
    r = Math.min(r, maxDim / Math.max(w, h, 1));
    return clamp(r, 0.5, 4);
  }

  function tierName() { return TIERS[tier].name; }

  function applyLabel() {
    if (!api || !api.onLabel) return;
    const txt = mode === 'auto' ? '⚡ 画质:自动·' + tierName() : '⚡ 画质:' + tierName();
    api.onLabel(txt, `CSS ${size.w}×${size.h} · DPR ${lastDpr.toFixed(2)} · 生效倍率 ${size.r.toFixed(2)} · 实际缓冲 ${size.bufW}×${size.bufH}`);
  }

  /** 应用当前档位的可选效果策略:性能档自动模式下关闭 Bloom(装饰层) */
  function applyEffects() {
    if (!api || !api.post || !api.post.bloom) return;
    api.post.bloom.enabled = LX.flags.on('bloom') && !(mode === 'auto' && tier === 2);
  }

  /** 唯一尺寸入口:视口/DPR/档位任一变化都从这里走一遍 */
  function applySize() {
    if (!api) return;
    const dpr = window.devicePixelRatio || 1;
    lastDpr = dpr;
    size.w = Math.max(Math.round(window.innerWidth), 1);
    size.h = Math.max(Math.round(window.innerHeight), 1);
    size.r = computeR(tier, size.w, size.h, dpr);
    size.bufW = Math.round(size.w * size.r);
    size.bufH = Math.round(size.h * size.r);
    api.renderer.setPixelRatio(size.r);
    api.renderer.setSize(size.w, size.h);
    if (api.post && api.post.setSize) api.post.setSize(size.w, size.h);
    if (api.camera) {
      api.camera.aspect = size.w / size.h;
      api.camera.updateProjectionMatrix();
    }
    applyLabel();
  }

  function enterTier(idx, m) {
    tier = clamp(idx, 0, 2);
    mode = m;
    warm = 0; overT = 0; upT = 0; cool = 0;
    applyEffects();
    applySize();
  }

  /** 主循环每帧喂入:自动策略 + DPR 变化兜底检测(跨显示器拖动) */
  function frame(dt, ctx) {
    if (!api) return;
    dprCheck += dt;
    if (dprCheck > 2) {
      dprCheck = 0;
      const d = window.devicePixelRatio || 1;
      if (Math.abs(d - lastDpr) > 0.01) applySize();
    }
    fpsAcc += dt; fpsN += 1;
    if (fpsAcc >= 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    if (mode !== 'auto') return;
    const hidden = document.hidden;
    const blocked = busy || hidden || (ctx && ctx.transitioning);
    if (blocked) { warm = Math.min(warm + dt, AUTO.warmup); overT = 0; upT = 0; return; }
    cool = Math.max(0, cool - dt);
    if (warm < AUTO.warmup) { warm += dt; return; }
    const ft = 1000 / Math.max(fps, 1);
    if (ft > AUTO.overMs) { overT += dt; upT = 0; }
    else if (ft < AUTO.upMs) { upT += dt; overT = 0; }
    else { overT = 0; upT = 0; }
    if (overT >= AUTO.overFor && cool <= 0 && tier < 2) {
      enterTier(tier + 1, 'auto');
    } else if (upT >= AUTO.upFor && cool <= 0 && tier > ceiling) {
      enterTier(tier - 1, 'auto');
    }
  }

  return {
    /** sceneManager 装配后调用一次;mobile=true 时自动档上限=标准 */
    init(opts) {
      api = opts;
      maxDim = Math.min(
        opts.renderer.capabilities.maxTextureSize || 4096,
        opts.renderer.capabilities.maxRenderbufferSize || 4096);
      if (opts.mobile) ceiling = 1;
      tier = ceiling; // 自动模式从设备允许的最高档起步
      applyEffects();
      applySize();
    },
    /** 手动选档(退出自动;URL q= 参数走这里) */
    set(idx) { enterTier(clamp(Number(idx) | 0, 0, 2), 'manual'); },
    /** 进入自动模式(按设备上限生效) */
    setAuto() { enterTier(ceiling, 'auto'); },
    /** 按钮循环:高清 → 标准 → 性能 → 自动 → 高清 */
    cycle() {
      if (mode === 'auto') enterTier(0, 'manual');
      else if (tier < 2) enterTier(tier + 1, 'manual');
      else this.setAuto();
    },
    /** 唯一尺寸入口(resize / ResizeObserver / DPR 变化) */
    applySize,
    /** 主循环喂帧 */
    frame,
    /** 导出/重负载期间暂停自动采样 */
    setBusy(v) { busy = !!v; },
    /** Q0 诊断:实际缓冲与各级目标尺寸(C01/C02 证据) */
    diag() {
      if (!api) return null;
      const d = {
        mode, tier: tierName(),
        css: [size.w, size.h],
        sysDPR: +(window.devicePixelRatio || 1).toFixed(3),
        r: +size.r.toFixed(3),
        drawingBuffer: [api.renderer.domElement.width, api.renderer.domElement.height],
        maxTexDim: maxDim,
        flags: {
          bloom: !!LX.flags.on('bloom'), fxaa: !!LX.flags.on('fxaa'),
          ssao: !!LX.flags.on('ssao'), vignette: !!LX.flags.on('vignette'),
        },
        fps: Math.round(fps * 10) / 10,
      };
      const post = api.post;
      if (post && post.composer) {
        d.composer = {
          pr: +post.composer._pixelRatio.toFixed(3),
          rt1: [Math.round(post.composer.renderTarget1.width), Math.round(post.composer.renderTarget1.height)],
          samples: post.composer.renderTarget1.samples || 0,
        };
        d.passes = post.composer.passes.map((p) => ({ name: p.constructor.name, enabled: !!p.enabled }));
        if (post.ssao && post.ssao.beautyRenderTarget) {
          d.ssaoBeauty = [Math.round(post.ssao.beautyRenderTarget.width), Math.round(post.ssao.beautyRenderTarget.height)];
        }
      }
      return d;
    },
    get state() { return { mode, tier, name: tierName(), r: size.r, bufW: size.bufW, bufH: size.bufH, ceiling }; },
  };
})();
