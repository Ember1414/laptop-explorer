/* ============================================================
 * models/laptop.js — 整机外观(根节点)
 * 楔形机身(前薄后厚,ExtrudeGeometry 轮廓挤出)、真实开孔的侧墙
 * (接口/散热槽)、C 壳顶板(键帽井/触控板真实下沉)、屏幕总成、
 * 合页开合动画。几何建模遵守 QUALITY_BASELINE 〇 铁律。
 * ============================================================ */
window.LX = window.LX || {};
LX.models = LX.models || {};
LX.models.laptop = {};

// 键盘实际输入缓冲(打字 → 屏幕记事本,模块级:整机/键盘节点共用)
const TYPED = [];

/* ---------- 屏幕总成(盖):合盖姿态,铰链在原点,盖体沿 +z 平铺 ----------
 * F1 尺寸骨架:LX.profile(参考 X1 Carbon Gen 11)
 * 盖厚 3.7mm(合盖总厚 15.36 − 基座 11.6),有效显示区 301.55×188.47mm,
 * 基础 IPS 面板 = 防眩光表面、无整面外玻璃;边框顶 10mm / 下巴 22mm / 侧 7mm。
 * A 壳与边框芯实体恢复投影;发光面/贴花单独排除。 */
LX.models.laptop.buildScreenLid = function () {
  const P = LX.profile;
  const lid = new THREE.Group();
  const M = LX.materials;

  const L = P.lid, S = P.screen;
  const LIDW = P.body.W;             // 3.156
  const LIDL = L.len;                // 盖板长(局部 +z,自转轴)2.207
  const gapZ = L.gap / 2;            // 铰链缝半宽 0.009
  const coreT = 0.026, shellT = 0.011; // 边框芯 2.6mm + A 壳 1.1mm = 3.7mm
  const actZ1 = gapZ + LIDL - 0.10;  // 有效区上缘(顶边框 10mm)
  const actZ0 = actZ1 - S.H;         // 有效区下缘(下巴 22mm)
  const actZC = (actZ0 + actZ1) / 2;

  // A 壳(外板,碳纤维增强塑料哑光深黑;圆角按四角曲率,不是全局统一半径)
  const shell = LX.geo.rbox(LIDW, shellT, LIDL, M.carbonTop(), 0.010, 2);
  shell.position.set(0, shellT / 2, gapZ + LIDL / 2);

  // B 面边框芯(深色塑料,屏幕开孔真实贯通 —— 孔壁即可见深度):
  // 挤出后旋转 occupy y ∈ [-coreT, 0],B 面朝 -y(合盖时朝键盘)
  const coreShape = new THREE.Shape();
  coreShape.moveTo(-LIDW / 2, gapZ);
  coreShape.lineTo(LIDW / 2, gapZ);
  coreShape.lineTo(LIDW / 2, gapZ + LIDL);
  coreShape.lineTo(-LIDW / 2, gapZ + LIDL);
  coreShape.closePath();
  coreShape.holes.push(LX.geo.rectHole(0, actZC, S.W, S.H));
  const coreGeo = LX.geo.extrudeWithHoles(coreShape, { depth: coreT, bevel: true });
  coreGeo.rotateX(Math.PI / 2); // 轮廓 u→x, v→z, 挤出→ -y
  const core = new THREE.Mesh(coreGeo, M.bezel());

  // 屏幕:自发光"桌面"(壁纸 + 实时时钟 + 任务栏),开盖后半程点亮(开盖唤醒)
  // Q3(spec 8.1/8.2):逻辑桌面固定 1024×640(窗口布局/输入坐标/命中盒
  // 全部不变),纹理像素按屏幕投影像素分四级,带升降回差,由
  // LX.adaptScreen 按当前相机投影选级。绘制统一走逻辑坐标 + setTransform。
  const DESK_LEVELS = [1024, 1536, 2048, 3072];
  let deskLevelIdx = 0;
  let deskCv = document.createElement('canvas');
  deskCv.width = 1024; deskCv.height = 640;
  let dg = deskCv.getContext('2d');
  /* ----- EmberOS 桌面状态(屏幕可交互:图标/窗口/虚拟光标/虚拟键盘) ----- */
  const OS = {
    wallpaperImg: null,
    cursor: { x: 760, y: 320, show: false },
    wins: { notepad: true, pc: false, settings: false },
    winPos: { notepad: [490, 66], pc: [80, 360], settings: [490, 410] }, // 窗口可拖动
    drag: null, // {win, ox, oy, moved}
    wallIdx: 0, // 壁纸预设索引(0=默认;点桌面"壁纸"图标循环)
    focus: 'notepad',
    osk: false,
    hits: [],
    menu: null,   // 右键菜单 {x, y, items:[{k,label,y}]}
    scroll: 0,    // 记事本行滚动(中键拖动 = 滚动)
  };
  lid.userData.os = OS;
  lid.userData.osMove = (cx, cy) => {
    const dx = cx - OS.cursor.x, dy = cy - OS.cursor.y;
    OS.cursor.x = cx; OS.cursor.y = cy; OS.cursor.show = true;
    if (dx * dx + dy * dy > 9) lid.userData.typedDirty = true;
  };
  lid.userData.osClick = (cx, cy) => {
    OS.cursor.x = cx; OS.cursor.y = cy; OS.cursor.show = true;
    osClickHit(cx, cy);
    lid.userData.typedDirty = true;
  };
  // E09:触控板相对位移用——不移动光标,在"当前光标位置"执行点击(抬手指不跳位)
  const osClickHit = (cx, cy) => {
    // 右键菜单优先:命中菜单项执行,点在菜单外=关闭并吃掉这次点击
    if (OS.menu) {
      const m = OS.menu;
      for (const it of m.items) {
        if (cx >= m.x + 6 && cx <= m.x + 172 && cy >= it.y && cy <= it.y + 28) {
          runMenu(it.k);
          return;
        }
      }
      OS.menu = null;
      lid.userData.typedDirty = true;
      return;
    }
    for (const h of [...OS.hits].reverse()) {
      if (cx < h.x || cx > h.x + h.w || cy < h.y || cy > h.y + h.h) continue;
      if (h.t === 'icon' || h.t === 'task' || h.t === 'title') { OS.wins[h.win] = true; OS.focus = h.win; }
      else if (h.t === 'close') { OS.wins[h.win] = false; }
      else if (h.t === 'wall') {
        // 桌面"壁纸"图标:循环预设(换回原始 = 再循环或从设置选"默认")
        OS.wallpaperImg = null;
        OS.wallIdx = (OS.wallIdx + 1) % 4;
      }
      else if (h.t === 'wall-set') { OS.wallpaperImg = null; OS.wallIdx = h.idx; }
      else if (h.t === 'wall-local') { const inp = document.getElementById('wall-input'); if (inp) inp.click(); }
      else if (h.t === 'osk-toggle') { OS.osk = !OS.osk; }
      else if (h.t === 'key') {
        if (h.ch === '⌫') TYPED.pop();
        else if (h.ch === '⏎') TYPED.push('\n');
        else if (h.ch === '␣') TYPED.push(' ');
        else TYPED.push(h.ch);
        if (TYPED.length > 150) TYPED.shift();
      }
      break;
    }
  };
  lid.userData.osClickHere = () => {
    osClickHit(OS.cursor.x, OS.cursor.y);
    lid.userData.typedDirty = true;
  };
  /* 右键菜单(TrackPoint 右键 / 屏幕右键):只做本模拟系统里真实存在的三项,
   * 不假装能"刷新系统"之类。 */
  const MENU_ITEMS = [
    { k: 'open-settings', label: '显示设置(壁纸)' },
    { k: 'open-pc', label: '此电脑' },
    { k: 'clear', label: '清空记事本' },
  ];
  function runMenu(k) {
    OS.menu = null;
    if (k === 'open-settings') { OS.wins.settings = true; OS.focus = 'settings'; }
    else if (k === 'open-pc') { OS.wins.pc = true; OS.focus = 'pc'; }
    else if (k === 'clear') { TYPED.length = 0; OS.scroll = 0; }
    lid.userData.typedDirty = true;
  }
  lid.userData.osRight = (cx, cy) => {
    OS.cursor.x = cx; OS.cursor.y = cy; OS.cursor.show = true;
    const totalH = MENU_ITEMS.length * 28 + 8;
    const mx = Math.min(Math.max(cx, 4), 1024 - 180);
    const my = Math.min(Math.max(cy, 4), 640 - totalH - 4);
    OS.menu = { x: mx, y: my, items: MENU_ITEMS.map((it, i) => ({ ...it, y: my + 4 + i * 28 })) };
    lid.userData.typedDirty = true;
  };
  // 中键 = 滚动:滚的是记事本内容(本模拟里唯一有可滚内容的窗口)
  lid.userData.osWheel = (lines) => {
    const max = Math.max(0, TYPED.join('').split('\n').length + 20);
    OS.scroll = Math.min(Math.max(OS.scroll + lines, 0), max);
    lid.userData.typedDirty = true;
  };
  /* ----- 窗口拖动(电脑模式交互升级) -----
   * osDown:按下时若命中标题栏 → 开始拖动;osDragMove:光标移动时窗口跟随;
   * osDrop:抬起结束,返回是否真的拖动过(未拖动则上层补发点击=聚焦) */
  lid.userData.osDown = (cx, cy) => {
    OS.cursor.x = cx; OS.cursor.y = cy; OS.cursor.show = true;
    for (const h of [...OS.hits].reverse()) {
      if (cx < h.x || cx > h.x + h.w || cy < h.y || cy > h.y + h.h) continue;
      if (h.t === 'title') OS.drag = { win: h.win, ox: cx - h.x, oy: cy - h.y, moved: false };
      break;
    }
    lid.userData.typedDirty = true;
  };
  lid.userData.osDragMove = (cx, cy) => {
    OS.cursor.x = cx; OS.cursor.y = cy; OS.cursor.show = true;
    if (!OS.drag) return false;
    const pos = OS.winPos[OS.drag.win];
    if (pos) {
      const nx = Math.min(Math.max(cx - OS.drag.ox, -40), 1024 - 80);
      const ny = Math.min(Math.max(cy - OS.drag.oy, 0), 640 - 34);
      if (!OS.drag.moved && (Math.abs(nx - pos[0]) > 1 || Math.abs(ny - pos[1]) > 1)) OS.drag.moved = true;
      pos[0] = nx; pos[1] = ny;
      lid.userData.typedDirty = true;
    }
    return true;
  };
  lid.userData.osDrop = () => {
    const moved = OS.drag ? !!OS.drag.moved : false;
    OS.drag = null;
    lid.userData.typedDirty = true;
    return moved;
  };
  lid.userData.setWallpaper = (img) => { OS.wallpaperImg = img; lid.userData.typedDirty = true; };

  let lastClockKey = '';
  const drawDesk = () => {
    // Q3:逻辑坐标 1024×640 → 实际纹理像素的缩放;所有既有绘制代码零改动
    const k = deskCv.width / 1024;
    dg.setTransform(k, 0, 0, k, 0, 0);
    const now = new Date(); // 与真实系统时间一致
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dateStr = now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
    OS.hits = [];
    // 电脑模式横幅(sceneManager 进入/退出 PC 时通过 LX.osPC 开关)
    if (OS.pcHint) {
      dg.fillStyle = 'rgba(20,160,110,0.92)';
      dg.fillRect(0, 0, 1024, 34);
      dg.fillStyle = '#fff'; dg.font = 'bold 17px monospace'; dg.textAlign = 'center';
      dg.fillText('🖱 电脑模式已激活 · 移动鼠标/触控板 = 光标 · 点击 = 打开 · P 或 Esc 退出', 512, 24);
    }
    // 壁纸:预设四套(点"壁纸"图标循环切换,含默认)或用户图片(cover 铺满)
    const WALLS = [
      { name: '默认', stops: [['#0b1e33', 0], ['#123a52', 0.55], ['#0a2b3a', 1]], glows: [['rgba(120,200,255,0.10)', 300, 220, 260, 170, -0.5], ['rgba(80,255,200,0.07)', 760, 420, 300, 200, 0.4]] },
      { name: '极光', stops: [['#06131f', 0], ['#0d3b2e', 0.5], ['#1a5f4a', 0.78], ['#021019', 1]], glows: [['rgba(80,255,190,0.13)', 512, 300, 380, 240, -0.35], ['rgba(120,180,255,0.08)', 300, 430, 300, 180, 0.3]] },
      { name: '暮色', stops: [['#1a0f2e', 0], ['#4a1e42', 0.5], ['#8a3a3a', 0.8], ['#2a1020', 1]], glows: [['rgba(255,180,120,0.12)', 720, 220, 300, 200, -0.4], ['rgba(255,120,180,0.06)', 280, 400, 320, 200, 0.35]] },
      { name: '苔原', stops: [['#101a14', 0], ['#22392a', 0.55], ['#0e2018', 1]], glows: [['rgba(180,230,150,0.08)', 350, 260, 320, 200, -0.3], ['rgba(120,200,160,0.07)', 700, 420, 300, 190, 0.4]] },
    ];
    if (OS.wallpaperImg && OS.wallpaperImg.naturalWidth) {
      const img = OS.wallpaperImg;
      const s = Math.max(1024 / img.naturalWidth, 640 / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      dg.drawImage(img, (1024 - w) / 2, (640 - h) / 2, w, h);
    } else {
      const wp = WALLS[OS.wallIdx % WALLS.length];
      const grad = dg.createLinearGradient(0, 0, 1024, 640);
      wp.stops.forEach(([c, t]) => grad.addColorStop(t, c));
      dg.fillStyle = grad; dg.fillRect(0, 0, 1024, 640);
      for (const [col, cx, cy, rx, ry, rot] of wp.glows) {
        dg.fillStyle = col;
        dg.beginPath(); dg.ellipse(cx, cy, rx, ry, rot, 0, 7); dg.fill();
      }
    }
    // 桌面图标列(真实可点开)
    const icons = [['🖥', '此电脑', 'pc'], ['📝', '记事本', 'notepad'], ['⚙', '设置', 'settings'], ['🖼', '壁纸', 'wall']];
    dg.textAlign = 'center';
    icons.forEach(([em, name, win], i) => {
      const ix = 34, iy = 92 + i * 118;
      dg.fillStyle = 'rgba(10,16,24,0.5)';
      dg.fillRect(ix, iy, 96, 98);
      dg.strokeStyle = 'rgba(140,190,235,0.25)';
      dg.strokeRect(ix, iy, 96, 98);
      dg.font = '40px "Segoe UI Emoji", monospace';
      dg.fillStyle = '#e8f2fb';
      dg.fillText(em, ix + 48, iy + 52);
      dg.font = '15px "Microsoft YaHei", monospace';
      dg.fillText(name, ix + 48, iy + 84);
      OS.hits.push({ t: win === 'wall' ? 'wall' : 'icon', win, x: ix, y: iy, w: 96, h: 98 });
    });
    // 桌面时钟
    dg.fillStyle = 'rgba(230,242,250,0.92)';
    dg.font = 'bold 54px "Segoe UI", monospace';
    dg.fillText(`${hh}:${mm}`, 380, 200);
    dg.font = '24px "Segoe UI", monospace';
    dg.fillStyle = 'rgba(200,225,240,0.75)';
    dg.fillText(dateStr, 380, 240);
    // 窗口
    const drawWindow = (x, y, w, h, title, win) => {
      dg.fillStyle = 'rgba(18,24,32,0.94)'; dg.fillRect(x, y, w, h);
      dg.strokeStyle = 'rgba(120,180,230,0.5)'; dg.lineWidth = 2; dg.strokeRect(x, y, w, h);
      dg.fillStyle = '#2b3340'; dg.fillRect(x, y, w, 30);
      dg.fillStyle = '#cfe0ee'; dg.font = 'bold 15px monospace'; dg.textAlign = 'left';
      dg.fillText(title, x + 10, y + 21);
      OS.hits.push({ t: 'task', win, x, y, w: w - 30, h: 30 });
      OS.hits.push({ t: 'title', win, x, y, w: w - 30, h: 30 }); // 反序查找优先命中:标题=拖动区
      dg.fillStyle = '#a03030'; dg.fillRect(x + w - 26, y + 6, 20, 18);
      dg.fillStyle = '#fff'; dg.font = '13px monospace'; dg.fillText('✕', x + w - 21, y + 20);
      OS.hits.push({ t: 'close', win, x: x + w - 26, y: y + 6, w: 20, h: 18 });
    };
    if (OS.wins.notepad) {
      const [nx, ny] = OS.winPos.notepad;
      drawWindow(nx, ny, 490, 330, '记事本 — 键盘实时输入', 'notepad');
      dg.font = '19px monospace'; dg.fillStyle = '#dce8f2'; dg.textAlign = 'left';
      const lines = [];
      TYPED.join('').split('\n').forEach((seg) => {
        for (let i = 0; i < seg.length; i += 26) lines.push(seg.slice(i, i + 26));
      });
      // 内容坐标跟随窗口(旧版写死 506/134,窗口拖走后文字留在原地)
      // 中键滚轮:滚动量作用在"哪 9 行"上,光标行号同步偏移
      const maxScroll = Math.max(0, lines.length - 9);
      OS.scroll = Math.min(Math.max(OS.scroll, 0), maxScroll);
      const end = lines.length - Math.floor(OS.scroll);
      const view = lines.slice(Math.max(0, end - 9), end);
      view.forEach((ln, i) => dg.fillText(ln, nx + 16, ny + 68 + i * 27));
      if (OS.focus === 'notepad' && Math.floor(Date.now() / 500) % 2) {
        const lastLine = view.length ? view[view.length - 1] : '';
        dg.fillStyle = '#8fd4ff';
        dg.fillRect(nx + 16 + Math.min(lastLine.length % 26, 25) * 11, ny + 68 + Math.max(view.length - 1, 0) * 27 - 16, 10, 20);
      }
      // 滚动条(中键滚动时可见)
      if (lines.length > 9) {
        const trackH = 250, th = Math.max(24, trackH * 9 / lines.length);
        const ty = ny + 48 + (trackH - th) * (OS.scroll / Math.max(maxScroll, 1));
        dg.fillStyle = 'rgba(120,180,230,0.18)';
        dg.fillRect(nx + 470, ny + 48, 8, trackH);
        dg.fillStyle = 'rgba(140,200,240,0.65)';
        dg.fillRect(nx + 470, ty, 8, th);
      }
    }
    if (OS.wins.pc) {
      const [px, py] = OS.winPos.pc;
      drawWindow(px, py, 390, 220, '此电脑', 'pc');
      dg.font = '15px monospace'; dg.fillStyle = '#cfe0ee'; dg.textAlign = 'left';
      ['设备:Ember 14 · 屏 14" 2240×1400', 'CPU:LX Core i9 · 3.9GHz', '内存:16GB LPDDR5(板载焊接)', 'SSD:512GB NVMe(M2_1 · 2280)', '系统:EmberOS 13'].forEach((ln, i) => dg.fillText(ln, px + 14, py + 56 + i * 27));
    }
    if (OS.wins.settings) {
      const [sx, sy] = OS.winPos.settings;
      drawWindow(sx, sy, 460, 210, '设置', 'settings');
      dg.font = '15px monospace'; dg.fillStyle = '#cfe0ee'; dg.textAlign = 'left';
      dg.fillText('壁纸预设(点击应用):', sx + 14, sy + 50);
      // 四套预设色卡:点"壁纸"桌面图标也可循环
      const PREVIEWS = [['#123a52', '#0b1e33'], ['#0d3b2e', '#1a5f4a'], ['#4a1e42', '#8a3a3a'], ['#22392a', '#101a14']];
      PREVIEWS.forEach(([c1, c2], i) => {
        const bx = sx + 14 + i * 82;
        const pg = dg.createLinearGradient(bx, sy + 58, bx + 74, sy + 58 + 36);
        pg.addColorStop(0, c1); pg.addColorStop(1, c2);
        dg.fillStyle = pg; dg.fillRect(bx, sy + 58, 74, 36);
        dg.strokeStyle = (OS.wallpaperImg ? -1 : OS.wallIdx % 4) === i ? '#4cc2ff' : 'rgba(140,190,235,0.35)';
        dg.lineWidth = (OS.wallpaperImg ? -1 : OS.wallIdx % 4) === i ? 3 : 1;
        dg.strokeRect(bx, sy + 58, 74, 36);
        dg.font = '12px "Microsoft YaHei", monospace'; dg.fillStyle = '#cfe0ee';
        dg.fillText(['默认', '极光', '暮色', '苔原'][i], bx + 24, sy + 110);
        OS.hits.push({ t: 'wall-set', idx: i, x: bx, y: sy + 58, w: 74, h: 36 });
      });
      dg.fillStyle = '#2f6f9f'; dg.fillRect(sx + 14, sy + 128, 150, 32);
      dg.fillStyle = '#fff'; dg.font = '15px monospace';
      dg.fillText('🖼 本地图片…', sx + 32, sy + 150);
      OS.hits.push({ t: 'wall-local', x: sx + 14, y: sy + 128, w: 150, h: 32 });
      dg.fillStyle = '#cfe0ee'; dg.font = '13px monospace';
      dg.fillText('输入:真实键盘 / 屏幕虚拟键盘', sx + 14, sy + 180);
    }
    // 快速输入条:记事本未打开时,键盘输入也随时可见(字不会"消失")
    if (!OS.wins.notepad && TYPED.length) {
      const txt = TYPED.join('').replace(/\n/g, ' ⏎ ').slice(-34);
      dg.fillStyle = 'rgba(14,20,28,0.88)';
      dg.fillRect(60, 524, 640, 48);
      dg.strokeStyle = 'rgba(120,180,230,0.5)'; dg.lineWidth = 2; dg.strokeRect(60, 524, 640, 48);
      dg.fillStyle = '#dce8f2'; dg.font = '20px monospace'; dg.textAlign = 'left';
      dg.fillText(txt, 76, 555);
    }
    // 任务栏
    dg.fillStyle = 'rgba(8,14,20,0.85)'; dg.fillRect(0, 592, 1024, 48);
    dg.fillStyle = '#4cc2ff';
    dg.beginPath(); dg.arc(30, 616, 12, 0, 7); dg.fill();
    dg.fillStyle = 'rgba(255,255,255,0.85)'; dg.font = '16px monospace'; dg.textAlign = 'left';
    dg.fillText(OS.osk ? '⌨ 隐藏键盘' : '⌨ 虚拟键盘', 56, 622);
    OS.hits.push({ t: 'osk-toggle', x: 50, y: 600, w: 150, h: 34 });
    dg.fillStyle = 'rgba(230,242,250,0.85)';
    dg.textAlign = 'right'; // 右对齐:旧版左对齐从 x=1004 画起,"Ember · 15:48"溢出右缘
    dg.fillText(`Ember · ${hh}:${mm}`, 1006, 622);
    dg.textAlign = 'left';
    // 虚拟键盘(手机/触屏友好)
    if (OS.osk) {
      OS.oskKeys = [];
      const rows = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
      rows.forEach((row, r) => {
        row.split('').forEach((ch, i) => {
          const kx = 300 + i * 40 + r * 20, ky = 396 + r * 46;
          dg.fillStyle = 'rgba(30,38,50,0.92)'; dg.fillRect(kx, ky, 36, 40);
          dg.strokeStyle = 'rgba(120,180,230,0.4)'; dg.strokeRect(kx, ky, 36, 40);
          dg.fillStyle = '#dce8f2'; dg.font = '16px monospace'; dg.textAlign = 'center';
          dg.fillText(ch.toUpperCase(), kx + 18, ky + 26);
          OS.hits.push({ t: 'key', ch, x: kx, y: ky, w: 36, h: 40 });
        });
      });
      [['⌫', 740, 396], ['␣', 470, 534], ['⏎', 740, 534]].forEach(([ch, kx, ky]) => {
        dg.fillStyle = 'rgba(30,38,50,0.92)'; dg.fillRect(kx, ky, ch === '␣' ? 200 : 64, 40);
        dg.strokeStyle = 'rgba(120,180,230,0.4)'; dg.strokeRect(kx, ky, ch === '␣' ? 200 : 64, 40);
        dg.fillStyle = '#dce8f2'; dg.font = '16px monospace'; dg.textAlign = 'center';
        dg.fillText(ch, kx + (ch === '␣' ? 100 : 32), ky + 26);
        OS.hits.push({ t: 'key', ch, x: kx, y: ky, w: ch === '␣' ? 200 : 64, h: 40 });
      });
    }
    // 右键菜单(最上层,光标下)
    if (OS.menu) {
      const m = OS.menu, w = 176;
      dg.fillStyle = 'rgba(16,22,30,0.97)';
      dg.fillRect(m.x, m.y, w, m.items.length * 28 + 8);
      dg.strokeStyle = 'rgba(120,180,230,0.55)'; dg.lineWidth = 1.5;
      dg.strokeRect(m.x, m.y, w, m.items.length * 28 + 8);
      dg.textAlign = 'left'; dg.font = '15px "Microsoft YaHei", monospace';
      m.items.forEach((it) => {
        dg.strokeStyle = 'rgba(120,180,230,0.14)';
        dg.beginPath(); dg.moveTo(m.x + 6, it.y + 27); dg.lineTo(m.x + w - 6, it.y + 27); dg.stroke();
        dg.fillStyle = '#dce8f2';
        dg.fillText(it.label, m.x + 12, it.y + 20);
      });
    }
    // 虚拟光标
    if (OS.cursor.show) {
      const { x, y } = OS.cursor;
      dg.fillStyle = '#fff';
      dg.beginPath(); dg.moveTo(x, y); dg.lineTo(x + 14, y + 10); dg.lineTo(x + 5, y + 13); dg.closePath(); dg.fill();
      dg.strokeStyle = '#1a1e24'; dg.lineWidth = 1.5; dg.stroke();
    }
    lastClockKey = hh + ':' + mm;
  };
  drawDesk();
  let deskTex = new THREE.CanvasTexture(deskCv);
  deskTex.encoding = THREE.sRGBEncoding;
  const screenMat = LX.materials.screenPanel(deskTex); // C:防眩光颗粒 + 镜面反射
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(S.W, S.H), screenMat);
  screen.rotation.x = Math.PI / 2; // 法线朝 -y:合盖时藏于开孔内,开盖朝向用户
  screen.position.set(0, -0.018, actZC); // 沉入孔内 0.8mm(孔壁可见真实深度)
  const screenGrp = new THREE.Group();
  screenGrp.name = 'screen'; // 屏幕 = 显示原理子节点入口(点屏幕看 LCD/OLED/扫描)
  screenGrp.add(screen); // 关键修复:screen 必须挂进 screenGrp —— 此前组是孤儿,
                         // 电脑模式射线永远打不中屏幕(点击全部无反应)

  // 摄像头模组入口(边框顶部的小镜头 +'camera' 子节点入口;隐形命中盒扩大点击区)
  // G11 为电子隐私开关(无物理挡片),因此这里只有开孔 + 保护窗 + 指示灯
  const camModule = new THREE.Group();
  camModule.name = 'camera';
  camModule.position.set(0, -coreT, actZ1 + 0.05);
  const camWinGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.004, 24);
  const camWin = new THREE.Mesh(camWinGeo, M.mat(0x05070a, { metalness: 0.2, roughness: 0.08, envMapIntensity: 1.4 }));
  camWin.position.y = -0.002;
  const camDot = LX.geo.cyl(0.011, 0.018, M.mat(0x0a0d12, { roughness: 0.25 }), 18); // 轴向 y:镜头朝 -y
  camDot.position.y = -0.011;
  const camRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.0215, 0.0022, 8, 28),
    M.mat(0x2a2f38, { metalness: 0.7, roughness: 0.35 }));
  camRing.rotation.x = Math.PI / 2;
  camRing.position.y = -0.004;
  const camLedMat = M.led(0xffffff, 0.0); // 摄像头工作指示灯(开盖唤醒后亮)
  const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 8), camLedMat);
  camLed.position.set(0.055, -0.001, 0);
  // 双麦克风开孔(边框顶缘两个小孔)
  for (const dx of [-0.075, 0.075]) {
    const mh = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 12), M.mat(0x05070a, { roughness: 0.4 }));
    mh.position.set(dx, -0.001, 0);
    camModule.add(mh);
  }
  const camHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.30, 0.14, 0.07),
    new THREE.MeshBasicMaterial({ visible: false }));
  camModule.add(camWin, camDot, camRing, camLed, camHit);

  /* 左右两只独立转轴(不是一根通轴):x = ±1.25,长 50mm,Ø60mm→0.03。
   * 轴筒必须藏在盖板厚度内(-0.024 使筒顶 0.148 < A 壳面 0.153),
   * 否则合盖时两根圆棒会从顶盖上穿出来(旧实现即如此)。 */
  const barrels = LX.models.hinge.buildBarrels(1.25, 0.5, 0.030);
  barrels.name = 'hinge'; // 转轴子节点入口
  barrels.position.set(0, -0.024, gapZ);

  /* A 面 Ember 标识:斜置字样 + 红色品牌点。
   * 位置按拆解/产品照(C 级):靠铰链一侧的角落,斜向 30°。
   * 用自发光极低的灰色贴花,不做金属圆牌。
   * 站内品牌为虚构 Ember 14(EM1401),不使用真实厂商商标。 */
  const aCv = document.createElement('canvas');
  aCv.width = 512; aCv.height = 160;
  const ag = aCv.getContext('2d');
  ag.clearRect(0, 0, 512, 160);
  ag.save();
  ag.translate(256, 80);
  ag.rotate(-0.30);
  ag.textAlign = 'center';
  ag.textBaseline = 'middle';
  ag.font = '600 62px "Segoe UI", "Helvetica Neue", sans-serif';
  ag.fillStyle = 'rgba(176,182,190,0.92)';
  ag.fillText('Ember', 0, 0);
  // 品牌红点(位于字样右上方,旧版是字母 i 的点)
  ag.fillStyle = '#d0021b';
  ag.beginPath();
  ag.arc(102, -2, 7.5, 0, 7);
  ag.fill();
  // 型号小字(细小,近景才可见)
  ag.font = '500 17px "Segoe UI", sans-serif';
  ag.fillStyle = 'rgba(150,156,164,0.75)';
  ag.fillText('EM1401', 12, 40);
  ag.restore();
  const aTex = new THREE.CanvasTexture(aCv);
  aTex.encoding = THREE.sRGBEncoding;
  aTex.anisotropy = 8;
  const aMark = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.125),
    new THREE.MeshStandardMaterial({
      map: aTex, transparent: true, alphaTest: 0.12,
      roughness: 0.52, metalness: 0.15, envMapIntensity: 0.6,
    }));
  aMark.rotation.x = -Math.PI / 2;
  aMark.position.set(-0.92, shellT + 0.0008, gapZ + 0.30);
  screenGrp.add(screen);
  lid.add(shell, core, screenGrp, camModule, barrels, aMark);
  lid.userData.screenMat = screenMat;
  lid.userData.camLedMat = camLedMat;
  lid.userData.updateClock = () => {
    const now = new Date();
    const key = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    if (!lid.userData.typedDirty && key === lastClockKey) return;
    lid.userData.typedDirty = false;
    drawDesk();
    deskTex.needsUpdate = true;
  };
  // OS 交互 API 暴露给场景管理器(电脑模式的光标/点击/横幅)
  /* 合盖/开盖状态(U16):tick 前 2.1s 播放"开机开盖"曲线,之后由命令驱动。
   * 状态挂在 lid.userData 上 —— 屏幕总成在 buildScreenLid() 里建、
   * tick 在 build() 里跑,两个作用域只能用 userData 通信。 */
  lid.userData.lidTarget = -1.745;
  lid.userData.lidSleep = false;
  lid.sleepAmt = 0;
  LX.osMove = lid.userData.osMove;  LX.osClick = lid.userData.osClick;
  // E09:触控板相对位移所需——读当前光标(逻辑 1024×640 坐标)、原位点击
  LX.osCursor = () => ({ x: OS.cursor.x, y: OS.cursor.y });
  LX.osClickHere = lid.userData.osClickHere;
  LX.osDown = lid.userData.osDown;       // 窗口拖动:按下(命中标题栏则开始拖)
  LX.osDragMove = lid.userData.osDragMove; // 拖动中:窗口跟随光标
  LX.osDrop = lid.userData.osDrop;       // 抬起:结束拖动,返回是否移动过
  LX.osPC = (on) => { OS.pcHint = !!on; lid.userData.typedDirty = true; };
  // TrackPoint 右键 / 中键(T14)
  LX.osRight = (cx, cy) => lid.userData.osRight(cx, cy);
  LX.osRightHere = () => { lid.userData.osRight(OS.cursor.x, OS.cursor.y); };
  LX.osWheel = (lines) => lid.userData.osWheel(lines);
  LX.osMenu = () => OS.menu;   // 验收探针
  LX.osScroll = () => OS.scroll;
  // 合盖/开盖(U16):合盖 = 屏幕熄灭(睡眠),开盖 = 点亮
  LX.setLid = (open) => {
    lid.userData.lidTarget = open ? -1.745 : 0;
    lid.userData.lidSleep = !open;
  };
  LX.toggleLid = () => {
    const open = lid.userData.lidTarget !== -1.745;
    LX.setLid(open);
    return open;
  };
  LX.lidState = () => ({
    open: lid.userData.lidTarget === -1.745,
    sleep: lid.userData.lidSleep,
    angle: +lid.rotation.x.toFixed(3),
  });

  /* ----- Q3:桌面纹理按投影选级(spec 8.2) -----
   * 每隔 ~0.35s 由 sceneManager 调一次:把屏幕平面四角投影到当前渲染
   * 缓冲,取上下两边平均像素宽 × 1.5(文字余量,spec 6.2)作为纹理需求。
   * 升级回差 0.4s / 降级回差 2.5s,避免旋转时频繁重建;电脑模式只升不降
   * (打字中途变糊不可接受)。capW:设备能力上限(移动端 2048)。 */
  let _adaptCandidate = 0, _adaptUpT = 0, _adaptDownT = 0;
  const _adCorners = [-0.5, 0.5, 0.5, 0.5, 0.5, -0.5, -0.5, -0.5];
  const _adV = new THREE.Vector3();
  LX.adaptScreen = function (camera, renderer, capW, instant) {
    const mesh = screen; // PlaneGeometry(S.W, S.H),UV 即桌面逻辑映射
    const bufW = renderer.domElement.width, bufH = renderer.domElement.height;
    if (!bufW || !bufH) return deskLevelIdx;
    let wTop = 0, wBot = 0;
    const px = [];
    for (let i = 0; i < 4; i++) {
      _adV.set(_adCorners[i * 2] * S.W, _adCorners[i * 2 + 1] * S.H, 0);
      mesh.localToWorld(_adV).project(camera);
      px.push([(_adV.x * 0.5 + 0.5) * bufW, (-_adV.y * 0.5 + 0.5) * bufH]);
    }
    // px: 0=左上 1=右上 2=右下 3=左下(几何角点顺序对应)
    wTop = Math.hypot(px[1][0] - px[0][0], px[1][1] - px[0][1]);
    wBot = Math.hypot(px[2][0] - px[3][0], px[2][1] - px[3][1]);
    const proj = Math.max(wTop, wBot);
    const need = proj * 1.5;
    const cap = capW || 3072;
    let want = 0;
    for (let i = DESK_LEVELS.length - 1; i >= 0; i--) {
      if (DESK_LEVELS[i] <= Math.max(need, 1024) && DESK_LEVELS[i] <= cap) { want = i; break; }
    }
    if (instant) { // 高清导出前预载纹理(spec §11):跳过回差立即升档
      if (want > deskLevelIdx) applyDeskLevel(want);
      return deskLevelIdx;
    }
    if (want === deskLevelIdx) { _adaptUpT = 0; _adaptDownT = 0; return deskLevelIdx; }
    if (want > deskLevelIdx) { // 升级:持续 0.4s 才重建
      _adaptUpT += 0.35; _adaptDownT = 0;
      if (_adaptUpT >= 0.4) { applyDeskLevel(want); _adaptUpT = 0; }
    } else if (!OS.pcHint) { // 降级:持续 2.5s 且非电脑模式
      _adaptDownT += 0.35; _adaptUpT = 0;
      if (_adaptDownT >= 2.5) { applyDeskLevel(want); _adaptDownT = 0; }
    }
    return deskLevelIdx;
  };
  function applyDeskLevel(idx) {
    if (idx === deskLevelIdx) return;
    deskLevelIdx = idx;
    const pxW = DESK_LEVELS[idx];
    const old = deskTex;
    deskCv = document.createElement('canvas');
    deskCv.width = pxW; deskCv.height = Math.round(pxW * 640 / 1024);
    dg = deskCv.getContext('2d');
    deskTex = new THREE.CanvasTexture(deskCv);
    deskTex.encoding = THREE.sRGBEncoding;
    deskTex.anisotropy = (LX.renderer && LX.renderer.capabilities) ? LX.renderer.capabilities.getMaxAnisotropy() : 8;
    screenMat.emissiveMap = deskTex;
    screenMat.needsUpdate = true;
    if (old) old.dispose();
    lastClockKey = '';          // 强制完整重绘(纹理升级后全量重画)
    lid.userData.typedDirty = true;
    if (lid.userData.updateClock) lid.userData.updateClock();
  }
  // 壁纸:只能由用户主动选择(设置→更换壁纸)。
  // 旧实现在这里硬编码了开发者本机的 file:// 桌面路径 —— http 下必被浏览器
  // 拦截、每次重建 laptop 都报一条 error,且泄露本地路径,已删除。
  const wallInput = document.getElementById('wall-input');
  if (wallInput && !wallInput.dataset.wired) {
    wallInput.dataset.wired = '1';
    wallInput.addEventListener('change', () => {
      const f = wallInput.files && wallInput.files[0];
      if (!f) return;
      const img = new Image();
      img.onload = () => { OS.wallpaperImg = img; lid.userData.typedDirty = true; };
      img.src = URL.createObjectURL(f);
    });
  }
  // 修复(PHOTOREAL §8.2):实体恢复投影,只有发光面/贴花排除。
  // 旧实现整体 noCastShadow 是为了掩盖主光方向下的阴影带 —— 改由
  // core/lighting 的 shadow.normalBias + 主光方位解决,实体遮挡必须回归。
  lid.traverse((o) => {
    if (!o.isMesh) return;
    const isDecal = o.material && (o.material.transparent || o.material.visible === false);
    o.userData.noCastShadow = isDecal; // 贴花(字符/透明件)不投影,壳体投影
  });
  return lid;
};

/* ---------- 侧墙轮廓(u=z, v=y),holes:接口开孔 ----------
 * F1 骨架:机身 315.6×222.5,底 y=0.015(脚垫上),顶 y=0.116(C 壳面) */
function sideWallShape(holes) {
  const s = new THREE.Shape();
  s.moveTo(-1.1125, 0.015);
  s.lineTo(1.1125, 0.015);
  s.lineTo(1.1125, 0.104);
  s.quadraticCurveTo(1.1125, 0.116, 1.0825, 0.116);  // 前顶圆角唇
  s.lineTo(-1.0825, 0.1205);                          // 顶缘向转轴微升(楔形)
  s.quadraticCurveTo(-1.1125, 0.121, -1.1125, 0.109);
  s.closePath();
  s.holes = holes;
  return s;
}

/** 侧墙(带真实接口开孔)。side:-1 左墙 / +1 右墙;孔位/尺寸来自 LX.profile */
LX.models.laptop.buildSideWall = function (side) {
  const P = LX.profile;
  const holes = [];
  for (const p of P.ports) {
    if (p.side !== side) continue;
    if (p.type === 'jack') holes.push(LX.geo.circleHole(p.z, P.portY, p.openR * 1.03));
    else holes.push(LX.geo.rectHole(p.z, P.portY, p.openW, p.openH));
  }
  const geo = LX.geo.extrudeWithHoles(sideWallShape(holes), { depth: 0.05 });
  geo.rotateY(-Math.PI / 2); // 挤出方向 → 世界 -x,轮廓 u → 世界 z
  const mesh = new THREE.Mesh(geo, LX.materials.magPaint());
  mesh.position.x = side < 0 ? -1.528 : 1.578; // 外侧面落在 ±1.578
  return mesh;
};

/** 后墙:两片散热格栅(双风扇排风,避开中央转轴区)。
 * 用户反馈修正:墙宽原为 ±1.1125(机身深度),而机身宽 ±1.578、侧墙内面
 * 在 ±1.528 —— 四角各留 41.5mm 空洞,正面看是"两边两个洞"。补齐到 ±1.528。 */
LX.models.laptop.buildRearWall = function (withVents = true) {
  const s = new THREE.Shape();
  s.moveTo(-1.528, 0.015);
  s.lineTo(1.528, 0.015);
  s.lineTo(1.528, 0.113);
  s.quadraticCurveTo(1.528, 0.125, 1.508, 0.125);
  s.lineTo(-1.508, 0.125);
  s.quadraticCurveTo(-1.528, 0.125, -1.528, 0.113);
  s.closePath();
  if (withVents) {
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        // 风道出口带 x 0.89..1.15:格栅只开在这个带内(风道对齐)
        s.holes.push(LX.geo.rectHole(sx * (0.90 + i * 0.036), 0.065, 0.026, 0.03));
      }
    }
  }
  const geo = LX.geo.extrudeWithHoles(s, { depth: 0.05 });
  const mesh = new THREE.Mesh(geo, LX.materials.magPaint());
  mesh.position.z = -1.1125; // 外侧面 -1.1125,向内挤出
  return mesh;
};

/** 前墙(无开孔)。宽度修正同后墙:补齐四角空洞;
 * 顶面中央下沉 1mm —— 与 C 壳缺口对齐,构成可目视的开盖凹槽 */
LX.models.laptop.buildFrontWall = function () {
  const s = new THREE.Shape();
  s.moveTo(-1.528, 0.015);
  s.lineTo(1.528, 0.015);
  s.lineTo(1.528, 0.104);
  s.quadraticCurveTo(1.528, 0.116, 1.498, 0.116);
  s.lineTo(0.17, 0.116);
  s.quadraticCurveTo(0.135, 0.116, 0.125, 0.112);
  s.lineTo(0.125, 0.107);
  s.lineTo(-0.125, 0.107);
  s.lineTo(-0.125, 0.112);
  s.quadraticCurveTo(-0.135, 0.116, -0.17, 0.116);
  s.lineTo(-1.498, 0.116);
  s.quadraticCurveTo(-1.528, 0.116, -1.528, 0.104);
  s.closePath();
  const geo = LX.geo.extrudeWithHoles(s, { depth: 0.05 });
  const mesh = new THREE.Mesh(geo, LX.materials.magPaint());
  mesh.position.z = 1.0625; // 外侧面 +1.1125
  return mesh;
};

/** C 壳顶板:键帽井 / 触控板槽 / 扬声器孔阵全部真实开孔(有井壁有深度)
 * 前缘中央有开盖缺口(PHOTOREAL §4 C壳"前缘开盖缺口"):3.3mm 深 × 26mm 宽 */
LX.models.laptop.buildDeckPlate = function (withCutouts = true) {
  const P = LX.profile;
  const s = new THREE.Shape();
  s.moveTo(-1.578, -1.1125);
  s.lineTo(1.578, -1.1125);
  s.lineTo(1.578, 1.1125);
  // 前缘开盖缺口(中央)
  s.lineTo(0.13, 1.1125);
  s.lineTo(0.13, 1.0905);
  s.quadraticCurveTo(0.13, 1.0795, 0.115, 1.0795);
  s.lineTo(-0.115, 1.0795);
  s.quadraticCurveTo(-0.13, 1.0795, -0.13, 1.0905);
  s.lineTo(-0.13, 1.1125);
  s.lineTo(-1.578, 1.1125);
  s.closePath();
  if (withCutouts) {
    s.holes.push(LX.geo.rectHole(0, P.kb.zCenter, P.kb.wellW, P.kb.wellD));   // 键帽井
    s.holes.push(LX.geo.rectHole(0, P.touchpad.zCenter, P.touchpad.W, P.touchpad.H)); // 触控板槽
    // 扬声器孔阵:每侧 2 列 × 12 行 Ø1.5mm(细密点阵,位于键盘左右两侧的掌托内缘)
    // 位置为照片推算(C):太靠外会与侧墙内面重叠,因此内收到 1.44 / 1.472
    for (const sx of [-1, 1])
      for (const cx of [1.44, 1.472])
        for (let j = 0; j < 12; j++)
          s.holes.push(LX.geo.circleHole(sx * cx, -0.50 + j * 0.055, 0.0075));
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.010, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1,
  });
  geo.rotateX(Math.PI / 2); // 轮廓 u→世界 x,v→世界 z,挤出→世界 -y
  const mesh = new THREE.Mesh(geo, LX.materials.magPaint());
  mesh.position.y = 0.114; // 顶面 y=0.116(C 壳面)
  return mesh;
};

/* ---------- 接口内芯:孔内可见的真连接器(非黑洞) ----------
 * 开口尺寸来自 LX.profile(X1C G11 布局:左 C×2+HDMI+A / 右 A+3.5mm+锁孔)。
 * 连接器自外侧面 ±1.578 向内凹陷 shellD 深,斜视可见孔深与舌片触点。 */
function buildPortInternals() {
  const P = LX.profile;
  const M = LX.materials;
  const g = new THREE.Group();
  const shellM = M.mat(0x3a4048, { metalness: 0.85, roughness: 0.32 });
  const tongueM = M.mat(0x14171c, { metalness: 0.25, roughness: 0.55 });
  const pinT = [];
  const OUTER = 1.578;
  // 壳缘卷边:孔口一圈发丝级金属框(F2:消除"黑洞"观感,读作连接器屏蔽壳)。
  // 框平面在 (z,y),x 为深度方向:上下边横贯 z,左右边纵贯 y。
  const rimM = M.mat(0x9aa2ad, { metalness: 0.92, roughness: 0.32 });
  const mkRim = (w, h) => {
    // 孔内壁环:外沿贴合孔口,整体凹进墙内 2mm —— 斜视可见金属壳壁厚
    const rg = new THREE.Group();
    const t = 0.005, d = 0.006;
    const mkSeg = (sy, sz, lenY, lenZ) => {
      const seg = LX.geo.rbox(d, lenY, lenZ, rimM, 0.001, 1);
      seg.position.set(0, sy, sz);
      rg.add(seg);
    };
    mkSeg(h / 2 - t / 2, 0, t, w);       // 上边
    mkSeg(-h / 2 + t / 2, 0, t, w);      // 下边
    mkSeg(0, w / 2 - t / 2, h, t);       // z 正侧边
    mkSeg(0, -w / 2 + t / 2, h, t);      // z 负侧边
    return rg;
  };

  for (const p of P.ports) {
    const sx = p.side, x0 = sx * OUTER;
    if (p.type === 'usb-c') {
      const sh = LX.geo.rbox(p.shellD, 0.042, 0.096, shellM, 0.004, 1);
      sh.position.set(x0 - sx * p.shellD / 2, P.portY, p.z);
      const tg = LX.geo.rbox(0.09, 0.010, 0.056, tongueM, 0.002, 1);
      tg.position.set(x0 - sx * 0.024, P.portY, p.z);
      g.add(sh, tg);
      for (let i = 0; i < 12; i++) { // 上面一排 12 触点(可见侧)
        pinT.push({ p: [x0 - sx * (0.014 + i * 0.0038), P.portY + 0.0065, p.z - 0.022 + i * 0.004], r: [0, 0, 0] });
      }
      const rimC = mkRim(p.openW, p.openH); rimC.position.set(x0 - sx * 0.004, P.portY, p.z); g.add(rimC);
    } else if (p.type === 'usb-a') {
      const sh = LX.geo.rbox(p.shellD, 0.056, 0.13, shellM, 0.004, 1);
      sh.position.set(x0 - sx * p.shellD / 2, P.portY, p.z);
      const tg = LX.geo.rbox(0.115, 0.011, 0.10, tongueM, 0.002, 1); // 舌片在下半部
      tg.position.set(x0 - sx * 0.032, P.portY - 0.012, p.z);
      g.add(sh, tg);
      for (let i = 0; i < 4; i++) {
        pinT.push({ p: [x0 - sx * 0.026, P.portY - 0.005, p.z - 0.035 + i * 0.023], r: [0, 0, 0] });
      }
      const rimA = mkRim(p.openW, p.openH); rimA.position.set(x0 - sx * 0.004, P.portY, p.z); g.add(rimA);
    } else if (p.type === 'hdmi') {
      const sh = LX.geo.rbox(p.shellD, 0.058, 0.152, shellM, 0.004, 1);
      sh.position.set(x0 - sx * p.shellD / 2, P.portY, p.z);
      const tg = LX.geo.rbox(0.13, 0.013, 0.115, tongueM, 0.002, 1);
      tg.position.set(x0 - sx * 0.038, P.portY - 0.014, p.z);
      g.add(sh, tg);
      for (let i = 0; i < 10; i++) { // 19 针简化为可见面 10 针一排
        pinT.push({ p: [x0 - sx * 0.03, P.portY - 0.007, p.z - 0.05 + i * 0.011], r: [0, 0, 0] });
      }
      const rimH = mkRim(p.openW, p.openH); rimH.position.set(x0 - sx * 0.004, P.portY, p.z); g.add(rimH);
    } else if (p.type === 'jack') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.004, 8, 20),
        M.mat(0x8a8f98, { metalness: 0.9, roughness: 0.3 }));
      ring.rotation.y = Math.PI / 2;
      ring.position.set(x0 - sx * 0.008, P.portY, p.z);
      const bore = LX.geo.cyl(0.018, 0.05, M.dark(), 14);
      bore.rotation.z = Math.PI / 2;
      bore.position.set(x0 - sx * 0.028, P.portY, p.z);
      const insul = LX.geo.cyl(0.019, 0.006, M.mat(0x0c0e12, { roughness: 0.8 }), 14); // 绝缘环
      insul.rotation.z = Math.PI / 2;
      insul.position.set(x0 - sx * 0.02, P.portY, p.z);
      const brass = LX.geo.cyl(0.014, 0.03, M.mat(0xc9a227, { metalness: 0.95, roughness: 0.3 }), 12);
      brass.rotation.z = Math.PI / 2;
      brass.position.set(x0 - sx * 0.04, P.portY, p.z);
      g.add(ring, bore, insul, brass);
    } else if (p.type === 'kensington') {
      const slot = LX.geo.rbox(0.06, 0.024, p.shellD, M.mat(0x101318, { roughness: 0.7 }), 0.002, 1);
      slot.position.set(x0 - sx * 0.02, P.portY, p.z);
      const catchM = LX.geo.rbox(0.02, 0.012, 0.012, M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 }), 0.002, 1);
      catchM.position.set(x0 - sx * 0.035, P.portY, p.z + 0.02);
      g.add(slot, catchM);
    }
  }
  g.add(LX.instanced.build(new THREE.BoxGeometry(0.005, 0.0022, 0.0026),
    M.mat(0xc9a227, { metalness: 0.95, roughness: 0.25 }), pinT));
  return g;
}

/* ---------- 扬声器吸音布(C 壳孔阵下的暗色织物层) ----------
 * F1:C 壳扬声器点阵已改为真实透孔(buildDeckPlate),此处只保留
 * 孔阵背面的黑色织物/泡棉层,透过孔看到的是"布",不是空心。 */
function buildGrilleDots() {
  const M = LX.materials;
  const g = new THREE.Group();
  const fabric = M.mat(0x0d1013, { roughness: 0.95, metalness: 0.0 });
  for (const sx of [-1, 1]) {
    const pad = LX.geo.rbox(0.13, 0.004, 0.72, fabric, 0.001, 1);
    pad.position.set(sx * 1.505, 0.100, -0.1975);
    g.add(pad);
  }
  return g;
}

/* ---------- TrackPoint:红帽 + 帽下轴 + 三只实体按键 ----------
 * 帽体用 LatheGeometry:外缘圆柱 → 顶部内凹弧(真机帽中心略凹,指腹定位)。
 * 帽下露出 0.4mm 黑色基座环(压入键盘支撑板)。[photo] 尺寸为推算值。
 * opts: { x, z, deckY, scale, withButtons } —— 整机与键盘节点共用同一机构。 */
LX.models.laptop.buildTrackPoint = function (opts = {}) {
  const P = LX.profile;
  const M = LX.materials;
  const tp = P.trackpoint;
  const k = opts.scale || 1;
  const g = new THREE.Group();
  g.name = 'trackpoint-part';
  const deckY = opts.deckY === undefined ? 0.116 : opts.deckY;
  const x = opts.x === undefined ? tp.x : opts.x;
  const z = opts.z === undefined ? tp.z : opts.z;
  // 帽体总高 3mm(露出键帽面约 3mm;真机帽为 ~4mm 高、顶部内凹)
  const R = tp.capR * k, H = 0.030 * k;

  // 基座环(黑色塑料,压入支撑板)
  const bezel = LX.geo.cyl(R * 1.28, 0.004 * k, M.mat(0x101317, { roughness: 0.7 }), 24);
  bezel.position.set(x, deckY + 0.0015 * k, z);
  g.add(bezel);

  // 轴(金属杆,帽取下后可见)
  const shaft = LX.geo.cyl(tp.shaftR * k, 0.010 * k, M.mat(0x2a2e34, { metalness: 0.7, roughness: 0.4 }), 14);
  shaft.position.set(x, deckY + 0.006 * k, z);
  g.add(shaft);

  // 帽体:半径 2.25mm,高 2.2mm,顶面内凹
  const prof = [];
  prof.push(new THREE.Vector2(R * 0.96, 0));
  prof.push(new THREE.Vector2(R, H * 0.22));
  prof.push(new THREE.Vector2(R * 0.995, H * 0.55));
  prof.push(new THREE.Vector2(R * 0.90, H * 0.82));
  prof.push(new THREE.Vector2(R * 0.70, H * 0.95));
  prof.push(new THREE.Vector2(R * 0.42, H * 0.97));
  prof.push(new THREE.Vector2(R * 0.18, H * 0.90));  // 顶部内凹
  prof.push(new THREE.Vector2(0, H * 0.88));
  const cap = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), M.trackpoint());
  cap.name = 'tp-cap';           // 电脑模式:指点杆 = 相对位移输入
  cap.position.set(x, deckY + 0.004 * k, z);
  g.add(cap);

  // 帽顶细小抓握点(6 个浅凹,近景可见)
  const dotMat = M.mat(0x8d0f14, { roughness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.0016 * k, 6, 4), dotMat);
    d.position.set(x + Math.cos(a) * R * 0.55, deckY + 0.004 * k + H * 0.93, z + Math.sin(a) * R * 0.55);
    g.add(d);
  }

  /* 三只按键:左/中/右,位于空格排下方。中键带滚动纹(ThinkPad 传统)。
   * 键帽略向掌托方向倾斜 2°,与 C 壳斜面一致。 */
  if (opts.withButtons !== false) {
    const b = tp.btnRow;
    const btnMat = M.mat(0x1a1d22, { roughness: 0.62, metalness: 0.04, roughnessMap: LX.textures.grain() });
    const bw = b.w * k, bh = b.h * k, pitch = (b.w + b.gap) * k;
    const bz = opts.btnZ === undefined ? b.z : opts.btnZ;
    for (let i = -1; i <= 1; i++) {
      const grp = new THREE.Group();
      const capB = LX.geo.rbox(bw, 0.0075 * k, bh, btnMat, 0.002, 1);
      capB.position.y = 0.00375 * k;
      grp.add(capB);
      if (i === 0) { // 中键滚动纹:3 条浅凸棱
        for (let m = -1; m <= 1; m++) {
          const rib = LX.geo.rbox(bw * 0.24, 0.0012 * k, bh * 0.9, M.mat(0x2b3038, { roughness: 0.55 }), 0.0004, 1);
          rib.position.set(m * bw * 0.28, 0.0078 * k, 0);
          grp.add(rib);
        }
      }
      grp.name = i === -1 ? 'tp-btn-L' : (i === 0 ? 'tp-btn-M' : 'tp-btn-R');
      grp.position.set((opts.x === undefined ? tp.x : opts.x) + i * pitch, deckY + 0.0005 * k, bz);
      grp.rotation.x = 0.03;
      grp.userData.baseY = grp.position.y;
      g.add(grp);
    }
  }
  return g;
};

/* ---------- 根节点整机模型 ---------- */
LX.models.laptop.build = function () {
  const P = LX.profile;
  const g = new THREE.Group();
  const M = LX.materials;
  g.name = 'laptop-root'; // 根组不作为入口(旧名 'interior' 曾让全机变成一个巨型代理,吞掉键盘/触控板/充电器的悬停)

  // 底盖:真实壁厚(1.1mm)+ 双风扇进风槽 + 5 颗防丢十字螺丝(官方拆解数)
  const bs = new THREE.Shape();
  bs.moveTo(-1.548, -1.0825);
  bs.lineTo(1.548, -1.0825);
  bs.quadraticCurveTo(1.578, -1.0825, 1.578, -1.0525);
  bs.lineTo(1.578, 1.0525);
  bs.quadraticCurveTo(1.578, 1.0825, 1.548, 1.0825);
  bs.lineTo(-1.548, 1.0825);
  bs.quadraticCurveTo(-1.578, 1.0825, -1.578, 1.0525);
  bs.lineTo(-1.578, -1.0525);
  bs.quadraticCurveTo(-1.578, -1.0825, -1.548, -1.0825);
  bs.closePath();
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const cx = sx * (1.02 + (i - 2) * 0.06);
      bs.holes.push(LX.geo.rectHole(cx, -0.94, 0.03, 0.012));
      bs.holes.push(LX.geo.rectHole(cx, -0.82, 0.03, 0.012));
    }
  }
  const bottomGeo = LX.geo.extrudeWithHoles(bs, { depth: 0.011 });
  bottomGeo.rotateX(Math.PI / 2); // u→x, v→z, 挤出→ -y
  // 四边内缩 ~3mm:旧版底盖侧面与前后左右墙外侧面共面(y 0.015..0.026 重叠段),
  // 旋转时深度打架闪烁(用户反馈"底部四边闪烁");内缩后成为真实的面板缝
  bottomGeo.scale(0.998, 1, 0.996);
  const bottom = new THREE.Mesh(bottomGeo, M.magPaint());
  bottom.position.y = 0.026; // 占 y 0.015..0.026
  g.add(bottom);

  // 底盖防丢螺丝(十字头微凸出底面)
  const screwPts = [[-1.3, -0.98], [1.3, -0.98], [-1.35, 0.55], [1.35, 0.55], [0, 0.98]];
  const headT = [], slotT = [], slotT2 = [];
  for (const [px, pz] of screwPts) {
    headT.push({ p: [px, 0.012, pz], r: [0, 0.35, 0] });
    slotT.push({ p: [px, 0.0075, pz], r: [0, 0.35, 0] });
    slotT2.push({ p: [px, 0.0075, pz], r: [0, 0.35 + Math.PI / 2, 0] });
  }
  const steel = M.mat(0x9aa2ad, { metalness: 0.9, roughness: 0.3 });
  const slotMat = M.mat(0x14171c, { metalness: 0.6, roughness: 0.4 });
  g.add(
    LX.instanced.build(new THREE.CylinderGeometry(0.024, 0.024, 0.009, 14), steel, headT),
    LX.instanced.build(new THREE.BoxGeometry(0.036, 0.0025, 0.006), slotMat, slotT),
    LX.instanced.build(new THREE.BoxGeometry(0.036, 0.0025, 0.006), slotMat, slotT2)
  );

  // 四周墙体:侧墙带真实接口开孔,后墙带双风扇排风格栅
  g.add(
    LX.models.laptop.buildSideWall(-1),
    LX.models.laptop.buildSideWall(1),
    LX.models.laptop.buildRearWall(true),
    LX.models.laptop.buildFrontWall()
  );

  // 吸光内衬(透过接口/散热孔看到机身内部,而非背景)
  const liner = LX.geo.rbox(2.95, 0.05, 2.0, M.dark(), 0, 1);
  liner.position.y = 0.062;
  g.add(liner);

  // C 壳顶板(键帽井/触控板槽/扬声器孔阵真实下沉)
  g.add(LX.models.laptop.buildDeckPlate(true));

  // 键盘(6 行 ANSI,19.05mm 键距,1.5mm 键程)与触控板(110×65 玻璃)
  const kb = LX.models.keyboard.build();
  kb.group.name = 'keyboard'; // 键盘子节点入口
  kb.group.position.set(0, 0.0255, P.kb.zCenter); // 键帽顶 ≈ C 壳面(合盖擦过不穿插)
  g.add(kb.group);
  g.userData.keys = kb.keys; // 按压反馈契约:管理器驱动下沉动画
  // TrackPoint 属于键盘总成(帽 + 三键),不单独作为知识节点
  g.add(LX.models.laptop.buildTrackPoint());
  const tpGrp = LX.models.touchpad.build({ demo: false }); // 装配视图:无手指演示件
  tpGrp.name = 'touchpad';    // 触控板子节点入口
  tpGrp.position.set(0, 0.062, P.touchpad.zCenter); // 玻璃顶面(局部0.054)与 C 壳面齐平
  g.add(tpGrp);

  // D 摄影:接触阴影。方向光阴影只给投射方向,贴地的一圈暗部才能把机器压在地面上
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 3.3),
    new THREE.MeshBasicMaterial({
      map: LX.textures.contactShadow(), transparent: true,
      depthWrite: false, opacity: 0.9,
    }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.0095, 0.02);
  contact.renderOrder = 1;
  contact.userData.noBounds = true; // 不参与取景包围盒(否则镜头会被贴花拉远)
  g.add(contact);

  // 橡胶脚垫(Ø14 × 1.5mm)
  for (const [fx, fz] of [[-1.4, -0.93], [1.4, -0.93], [-1.4, 0.93], [1.4, 0.93]]) {
    const foot = LX.geo.cyl(0.07, 0.015, M.rubber(), 16);
    foot.position.set(fx, 0.0075, fz);
    g.add(foot);
  }

  // 拟真细节:接口内芯(孔内可见连接器)+ 扬声器织物层
  g.add(buildPortInternals(), buildGrilleDots());

  /* 底盖标签:只写已核对的机型/电气参数,并明示这是学习用复刻模型。
   * 不印虚构 FCC ID / 序列号(复刻不得伪造认证与可识别机器信息)。 */
  const regCv = document.createElement('canvas');
  regCv.width = 512; regCv.height = 128;
  const rg = regCv.getContext('2d');
  rg.fillStyle = '#d8dce2'; rg.fillRect(0, 0, 512, 128);
  rg.fillStyle = '#2b2f36';
  rg.font = 'bold 24px monospace';
  rg.fillText('Ember 14 · EM1401', 16, 36);
  rg.font = '18px monospace';
  rg.fillText('57 Wh · 20 V ⎓ 3.25 A (65 W USB-C)', 16, 68);
  rg.fillText('学习用复刻模型 · 参考 X1 Carbon Gen 11', 16, 98);
  const regTex = new THREE.CanvasTexture(regCv);
  regTex.encoding = THREE.sRGBEncoding;
  const regSticker = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.15),
    new THREE.MeshStandardMaterial({ map: regTex, roughness: 0.65, metalness: 0.05 }));
  regSticker.rotation.set(Math.PI / 2, 0, -0.018); // C2:标签轻微贴歪(完美即破绽)
  regSticker.position.set(0.5, 0.0145, -0.5);
  g.add(regSticker);

  // 电源指示灯(嵌在右墙外面,自发光,Bloom 拾取)
  const led = LX.geo.cyl(0.012, 0.004, M.led(), 10);
  led.rotation.z = Math.PI / 2;
  led.position.set(1.5805, 0.065, 0.92);
  g.add(led);

  // 屏幕总成,通过转轴连接;入场从合盖打开到约 100°
  const lid = LX.models.laptop.buildScreenLid();
  /* 转轴高度 = C 壳面 0.116 + 屏幕总成厚 0.026(合盖时 B 面正好落在 C 壳面上)。
   * 旧值 0.116 让盖板下沉 2.6mm 穿进 C 壳 —— F04 级装配错误,已修正。 */
  lid.position.set(0, 0.142, -1.1125); // 转轴轴线 × 后缘
  // 电源适配器(整机外配件,'charger' 子节点入口;完全在机身之外)
  const charger = LX.models.charger.build();
  charger.name = 'charger';
  charger.position.set(2.2, 0.02, 1.75);
  charger.rotation.y = -0.5;
  charger.userData.noBounds = true; // 外接配件,不参与取景包围盒
  g.add(charger);

  // 外接线缆(弯管):AC 电源线伸向墙插方向;DC 输出线绕到机身后侧,
  // 精确插入左墙 TB4 #1 充电口(参考机型 USB-C 在左侧)
  const cableMat = M.mat(0x14171c, { roughness: 0.55, metalness: 0.05 });
  const mkCable = (pts, r) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 10, false), cableMat);
    m.userData.noBounds = true; // D:外接线缆不属于主体,不参与镜头取景
    return m;
  };
  g.add(mkCable([[1.68, 0.06, 1.98], [1.2, 0.03, 2.14], [0.1, 0.02, 2.24], [-0.9, 0.02, 2.3]], 0.016));
  // 线缆应力释放护套(出线口鼓包)
  for (const [sx, sz] of [[1.68, 1.98], [1.84, 1.6]]) {
    const relief = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), cableMat);
    relief.scale.set(1.6, 1, 1);
    relief.position.set(sx, 0.06, sz);
    relief.userData.noBounds = true;
    g.add(relief);
  }
  const acPlug = LX.geo.rbox(0.12, 0.1, 0.16, M.mat(0x2b2f36, { roughness: 0.55 }), 0.012, 1);
  acPlug.position.set(-1.02, 0.05, 2.34);
  acPlug.userData.noBounds = true;
  g.add(acPlug);
  // DC 线(充电器 → 左侧 TB4 #1):沿机身前缘绕行 + 左侧外侧行进,
  // 旧路径斜穿机身足迹(x 1.78→-0.6 与 z -0.25→-1.35 相交)造成穿模(用户反馈)
  g.add(mkCable([[1.84, 0.06, 1.55], [1.4, 0.05, 1.44], [0.5, 0.045, 1.48], [-0.7, 0.05, 1.4], [-1.66, 0.055, 0.95], [-1.7, 0.06, -0.1], [-1.61, 0.065, -0.76]], 0.013));
  const dcTip = LX.geo.cyl(0.016, 0.05, M.mat(0x3a3f47, { metalness: 0.6, roughness: 0.4 }), 12);
  dcTip.rotation.z = Math.PI / 2;
  dcTip.position.set(-1.56, 0.065, -0.82); // 对准左墙 TB4 #1(z -0.82)充电口
  dcTip.userData.noBounds = true;
  g.add(dcTip);

  // 内部探索入口(E10 修正:删除发光装饰环与常驻文字标签 —— 总规划 4.1
  // "产品观察下默认关闭装饰光环与不属于实物的标签")。
  // 保留隐形命中柱:点击机身任意位置即可进入内部,悬停提示由信息栏给出
  // —— 与描述"点击机身,拧下 5 颗防丢螺丝取下底盖看内部"一致。
  const intMark = new THREE.Group();
  intMark.name = 'interior';
  const haloHit = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.0, 0.06, 48),
    new THREE.MeshBasicMaterial({ visible: false }));
  haloHit.position.y = 0.03;
  haloHit.userData.noBounds = true;  // 引导件不参与取景包围盒
  haloHit.userData.isHitbox = true;  // 命中补足件:不进悬停轮廓、取景与命中盒
  intMark.add(haloHit);
  g.add(intMark);

  // 外接鼠标('mouse' 子节点入口:下钻看光学定位原理)
  const mouse = LX.models.mouse.build();
  mouse.name = 'mouse';
  mouse.position.set(-1.45, 0, 1.42);
  mouse.rotation.y = 0.4;
  mouse.userData.noBounds = true;
  g.add(mouse);

  // 键盘实际输入:打字/退格/回车 → 屏幕记事本;电源键开关屏幕
  let screenOn = true, typedDirty = false;
  // 修复:OS 状态是 buildScreenLid 内的局部变量,这里必须经 userData 取,
  // 旧代码直接引用 OS → 每次敲键抛 ReferenceError,打字进记事本完全不生效
  const osState = lid.userData.os;
  LX.onKeyPress = (id) => {
    if (id === 'pwr') { screenOn = !screenOn; typedDirty = true; return; }
    let ch = null;
    if (/^[a-z]$/i.test(id)) ch = id.toUpperCase(); // i 标志:3D 键帽发大写 'Q' 也能输入(此前字母键全部被丢弃)
    else if (/^[0-9`\-=[\];',./\\]$/.test(id)) ch = id;
    else if (id === 'space') ch = ' ';
    else if (id === 'enter') ch = '\n';
    else if (id === 'back') { TYPED.pop(); lid.userData.typedDirty = true; return; }
    if (ch) {
      // 首次输入自动打开记事本并聚焦(像真 OS:打字去往焦点窗口)
      if (!osState.wins.notepad) { osState.wins.notepad = true; osState.focus = 'notepad'; }
      TYPED.push(ch);
      if (TYPED.length > 150) TYPED.shift();
      typedDirty = true;
    }
    if (typedDirty) lid.userData.typedDirty = true;
  };

  g.add(lid);

  g.userData.tick = (dt, t) => {
    const lidTarget = lid.userData.lidTarget;
    const lidSleep = lid.userData.lidSleep;
    // 开机开盖:前 2.1s 走时间轴;之后由 lidTarget 控制(合盖/开盖命令)
    if (t < 2.1) {
      lid.rotation.x = -1.745 * LX.Ease.outCubic(Math.min(Math.max((t - 0.35) / 1.7, 0), 1));
    } else {
      lid.rotation.x += (lidTarget - lid.rotation.x) * Math.min(dt * 6.5, 1);
    }
    // 开盖唤醒:盖子过半后屏幕点亮、摄像头指示灯亮起(拟真开机感)
    const s = LX.Ease.outCubic(Math.min(Math.max((t - 1.15) / 1.0, 0), 1));
    // 合盖 = 睡眠:亮度按 sleepAmt 淡出(不是硬切),开盖再淡入
    lid.sleepAmt += ((lidSleep ? 1 : 0) - lid.sleepAmt) * Math.min(dt * 5, 1);
    const wake = 1 - lid.sleepAmt;
    lid.userData.screenMat.emissiveIntensity = (screenOn ? (0.05 + 1.45 * s) : 0.02) * wake;
    lid.userData.camLedMat.emissiveIntensity = screenOn ? 1.8 * s * wake : 0.0;
    if (lid.userData.updateClock) lid.userData.updateClock();
    typedDirty = false;
  };
  return g;
};
