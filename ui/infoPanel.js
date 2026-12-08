/* ============================================================
 * ui/infoPanel.js — 底部信息面板
 * 显示当前节点 label/description、悬停提示、叶子节点隐藏操作提示。
 * ============================================================ */
window.LX = window.LX || {};
LX.ui = LX.ui || {};

LX.ui.infoPanel = {
  _els: null,

  _els_() {
    if (!this._els) {
      this._els = {
        label: document.getElementById('node-label'),
        desc: document.getElementById('node-desc'),
        hint: document.getElementById('hover-hint'),
        enterTip: document.getElementById('enter-tip'),
      };
    }
    return this._els;
  },

  /** 渲染当前节点信息 */
  render(node) {
    const el = this._els_();
    el.label.textContent = node.label;
    el.desc.textContent = node.description;
    el.enterTip.style.display = node.children.length ? '' : 'none'; // 叶子节点隐藏提示(需求 5)
    this.renderSpec(node);
  },

  /** G2:右侧规格栏(只有带 spec 的节点才显示) */
  renderSpec(node) {
    const box = document.getElementById('spec-box');
    const list = document.getElementById('spec-list');
    if (!box || !list) return;
    const spec = node.spec;
    if (!spec) { box.style.display = 'none'; return; }
    box.style.display = '';
    list.innerHTML = '';
    Object.keys(spec).forEach((k) => {
      const row = document.createElement('div');
      row.className = 'spec-row';
      const kk = document.createElement('span');
      kk.className = 'spec-key';
      kk.textContent = k;
      const vv = document.createElement('span');
      vv.className = 'spec-val';
      vv.textContent = spec[k];
      row.appendChild(kk);
      row.appendChild(vv);
      list.appendChild(row);
    });
  },

  /** 悬停提示文字(空串 = 清除) */
  setHint(text) {
    this._els_().hint.textContent = text;
  },
};
