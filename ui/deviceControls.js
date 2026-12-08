/* ============================================================
 * ui/deviceControls.js — M1:设备状态 ↔ 交互面板 控件同步
 *
 * 进入节点显示 overlay 面板时,把控件(滑块/按钮/文案)同步到
 * LX.deviceState 的当前值——状态跨节点持久后,面板不能再显示
 * HTML 里的静态初值(否则滑块停在 35% 而实际负载已是 90%)。
 * 由 sceneManager.toggleOverlays 调用;任何失败不阻塞导航。
 * ============================================================ */
window.LX = window.LX || {};
LX.ui = LX.ui || {};

LX.ui.deviceControls = {
  syncPanel(nodeId) {
    try {
      const DS = LX.deviceState;
      if (!DS) return;

      if (nodeId === 'cooling') {
        const s = document.getElementById('cool-load');
        if (s) s.value = String(Math.round(DS.state.cpuLoad * 100));
      }

      if (nodeId === 'display' || nodeId === 'screen') {
        // 刷新率回写:走模型 api 同步 DOM 文案 + 3D 标签;
        // 面板刚显示时模型已构建,api 一定在。
        const m = window.__mgr;
        if (m && m.currentGroup && m.currentGroup.userData.api && m.currentGroup.userData.api.setHz) {
          m.currentGroup.userData.api.setHz(DS.state.displayHz);
        }
      }
    } catch (e) {
      window.__errs = window.__errs || [];
      if (window.__errs.length < 20) window.__errs.push('DCTRL:' + ((e && e.message) || e).toString().slice(0, 160));
    }
  },
};
