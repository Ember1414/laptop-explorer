// 审计:LX.models.* 跨文件引用完整性
const fs = require('fs');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = d + '/' + f; if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.js')) files.push(p); } })('models');
files.push('sceneTree.js', 'sceneManager.js');
const defined = {}, used = {};
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  let m;
  const rd = /LX\.models\.(\w+)\.(\w+)\s*=\s*function/g;
  while ((m = rd.exec(t))) defined[m[1] + '.' + m[2]] = f;
  const rd2 = /LX\.models\.(\w+)\.(\w+)\s*=\s*\(/g;
  while ((m = rd2.exec(t))) defined[m[1] + '.' + m[2]] = f;
  const ue = /LX\.models\.(\w+)\.(\w+)\(/g;
  while ((m = ue.exec(t))) {
    const k = m[1] + '.' + m[2];
    const short = f.split(/[\\/]/).pop();
    (used[k] = used[k] || []).push(short);
  }
}
let bad = 0;
for (const k in used) if (!defined[k]) { console.log('MISSING:', k, '<- used in', used[k].join(',')); bad++; }
console.log(bad ? bad + ' missing' : 'ALL CROSS-REFS OK');
console.log('defined total:', Object.keys(defined).length);
