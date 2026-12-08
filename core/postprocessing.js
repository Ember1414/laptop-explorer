/* ============================================================
 * core/postprocessing.js — EffectComposer 后处理管线(统一配置)
 * 链序:SSAO(或 RenderPass)→ Bloom → GammaCorrection → Vignette → FXAA
 * 依赖 index.html 预加载的 three r147 examples/js 后处理脚本;
 * 参数与开关来自 core/renderConfig.js(LX.render / LX.flags)。
 *
 * 关键事实(r147):
 * - tone mapping 在材质着色阶段写入渲染目标,composer 各 pass 拿到的
 *   已经是 ACES 压缩后的值,所以 Bloom 阈值按"压缩后"的量级给(0.85);
 * - SSAOPass 会自己渲染一遍 beauty + 一遍法线(SSAOPass.js render()),
 *   它不使用 readBuffer —— 因此 SSAO 开启时前置的 RenderPass 纯属浪费,
 *   本文件让两者互斥,一帧少渲染一整场。
 * - SSAOPass 的 beautyRenderTarget 独立创建且无采样,高 DPI 下锯齿正出在
 *   这一步,composer 主 RT 的 samples 对它无效,需要单独补 MSAA。
 * ============================================================ */
window.LX = window.LX || {};
LX.post = {};

/* 暗角:在 Gamma(已是 sRGB 显示空间)之后做,只压四角亮度,
 * 不改变中心曝光;按宽高比校正,超宽屏也不会出现椭圆压边。 */
const LXVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    aspect: { value: 1.0 },
    strength: { value: 0.12 },
  },
  vertexShader: [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}',
  ].join('\n'),
  fragmentShader: [
    'uniform sampler2D tDiffuse;',
    'uniform float aspect;',
    'uniform float strength;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec4 texel = texture2D(tDiffuse, vUv);',
    '  vec2 p = (vUv - vec2(0.5)) * vec2(aspect, 1.0) * 2.0;',
    // smoothstep 的 edge0 必须小于 edge1(GLSL 对反序未定义),反序写法先在部分驱动上会失效
    '  float vig = 1.0 - smoothstep(0.45, 1.25, length(p));',
    '  gl_FragColor = vec4(texel.rgb * mix(1.0 - strength, 1.0, vig), texel.a);',
    '}',
  ].join('\n'),
};

/**
 * 创建后处理管线。
 * @returns {object} { composer, bloom, ssao, fxaa, setSSAO(on), setSize(w, h), render() }
 *   字段名与旧接口一致(LX.setQuality / 低帧率降级 / 截图依赖),新增方法只增不改。
 */
LX.post.create = function (renderer, scene, camera) {
  const R = LX.render;
  const F = LX.flags;

  // ?fx=off:不建 composer,直出。保留同名接口,调用方无需分支
  if (!F.on('postprocessing')) {
    // 直出时没有 GammaCorrection pass,必须由 renderer 完成线性→sRGB,
    // 否则回退档的暗部会比正常档再暗一档(linear 值被当成 sRGB 显示)
    renderer.outputEncoding = THREE.sRGBEncoding;
    return {
      composer: null, bloom: null, ssao: null, fxaa: null,
      setSSAO() {},
      setSize() {},
      render() { renderer.render(scene, camera); },
    };
  }

  // 尺寸下限 1px:面板隐藏/折叠时 innerWidth 可能为 0,
  // 零尺寸 RT 会连续报 GL_INVALID_FRAMEBUFFER_OPERATION 并让 WebGL 提前静音报错
  const view = { w: Math.max(window.innerWidth, 1), h: Math.max(window.innerHeight, 1) };
  const width = view.w;
  const height = view.h;
  // 主 RT 开 4x MSAA(WebGL2):整条链的几何边缘由硬件多重采样消锯齿,
  // 只依赖尾端 FXAA 时,半分辨率 Bloom/AO 内部 RT 会把颗粒重新放大
  let composer;
  try {
    if (renderer.capabilities.isWebGL2) {
      composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(
        width * renderer.getPixelRatio(), height * renderer.getPixelRatio(),
        { samples: 4, type: THREE.HalfFloatType }));
    } else {
      composer = new THREE.EffectComposer(renderer);
    }
  } catch (e) {
    composer = new THREE.EffectComposer(renderer);
  }
  // DPR 与 RT 分辨率解耦:画质切换时 renderer 改了 pixelRatio,
  // composer 若不跟着改,场景仍然渲染在原分辨率上(旧实现的画质档几乎无效)
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(width, height);

  // 场景渲染:A/B 两条路都挂在链首,永远只启用一条
  const renderPass = new THREE.RenderPass(scene, camera);
  composer.addPass(renderPass);

  // SSAO:半径按场景尺度给(见 renderConfig),只补缝隙层次
  const ssao = new THREE.SSAOPass(scene, camera, width, height);
  ssao.kernelRadius = R.ssao.kernelRadius;
  ssao.minDistance = R.ssao.minDistance;
  ssao.maxDistance = R.ssao.maxDistance;
  // beauty 目标是独立 RT:补 MSAA,否则高 DPI 屏边缘一律是硬锯齿
  try {
    if (renderer.capabilities.isWebGL2) ssao.beautyRenderTarget.samples = 4;
  } catch (e) {
    window.__errs = window.__errs || [];
    if (window.__errs.length < 20) window.__errs.push('SSAO-MSAA:' + ((e && e.message) || e).toString().slice(0, 160));
  }
  composer.addPass(ssao);

  // Bloom:只让真正自发光的部件(屏幕/LED/粒子)出光晕
  let bloom = null;
  if (F.on('bloom')) {
    bloom = new THREE.UnrealBloomPass(
      new THREE.Vector2(width, height), R.bloom.strength, R.bloom.radius, R.bloom.threshold);
    composer.addPass(bloom);
  }

  // ACES 在 renderer 上逐材质完成;这里只做线性 → sRGB(背景色需预转线性)
  composer.addPass(new THREE.ShaderPass(THREE.GammaCorrectionShader));

  // 暗角(展示层)
  let vignette = null;
  if (F.on('vignette')) {
    vignette = new THREE.ShaderPass(LXVignetteShader);
    vignette.material.uniforms.strength.value = R.vignette;
    vignette.material.uniforms.aspect.value = width / Math.max(height, 1);
    composer.addPass(vignette);
  }

  // 抗锯齿:FXAA 始终开启(旧实现按 DPR≥1.5 关闭,高分屏反而最糊)
  let fxaa = null;
  if (F.on('fxaa')) {
    fxaa = new THREE.ShaderPass(THREE.FXAAShader);
    composer.addPass(fxaa);
  }
  const setFXAAResolution = () => {
    if (!fxaa) return;
    const dpr = renderer.getPixelRatio();
    fxaa.material.uniforms['resolution'].value.set(
      1 / (view.w * dpr), 1 / (view.h * dpr));
  };
  setFXAAResolution();

  /** SSAO 开关:关掉时补回 RenderPass,否则链首没有 pass 会黑屏 */
  function setSSAO(on) {
    const use = !!on && F.postprocessing.ssao;
    ssao.enabled = use;
    renderPass.enabled = !use;
  }
  setSSAO(F.postprocessing.ssao);

  return {
    composer, bloom, ssao, fxaa,
    setSSAO,
    setSize(w, h) {
      view.w = Math.max(w, 1);
      view.h = Math.max(h, 1);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(view.w, view.h);
      if (vignette) vignette.material.uniforms.aspect.value = view.w / view.h;
      setFXAAResolution();
    },
    render() { composer.render(); },
  };
};
