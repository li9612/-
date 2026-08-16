/* ============================================================
 * QA：全路径模拟验证（node qa/verify_paths.js）
 * 1) 枚举 4 职业 × 2 阵营 的全部合法选择路径
 * 2) 验证 3 结局全部可达；隐藏结局 A 对 4 职业各至少 1 条路径
 * 3) 复算 §8 表中 4 条"最优路径"的终值属性
 * ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

global.window = {};
const worldSrc = fs.readFileSync(path.join(__dirname, "..", "build", "app", "js", "world.js"), "utf8");
vm.runInThisContext(worldSrc);
const { CLASSES, NODES } = window.WORLD;

/* --- 与 game.js 相同的规则复刻 --- */
function checkReq(S, req) {
  if (!req) return true;
  if (req.war && S.war < req.war) return false;
  if (req.tech && S.tech < req.tech) return false;
  if (req.gold && S.gold < req.gold) return false;
  if (req.cls && S.cls !== req.cls) return false;
  return true;
}
function textOf(n, S) { return typeof n.text === "function" ? n.text(S) : n.text; }

function walk(S, trace, out, depth) {
  if (depth > 20) return;
  const n = NODES[S.node];
  if (!n) throw new Error("未知节点: " + S.node);
  if (n.ending) { out.push({ ending: n.ending, S, trace }); return; }
  if (n.autoGain && !S.auto[S.node]) { Object.assign(S.auto, { [S.node]: 1 }); applyGain(S, n.autoGain); }
  const visible = (n.choices || []).filter(c => !c.onlyCls || c.onlyCls === S.cls);
  const usable = visible.filter(c => checkReq(S, c.req));
  if (usable.length === 0) throw new Error("死路 @" + S.node + " trace=" + trace.join(">"));
  for (const c of usable) {
    const T = JSON.parse(JSON.stringify(S)); // 分支快照
    const tr = trace.slice();
    if (c.flag) T.flags[c.flag] = 1;
    if (c.init) { T.cls = c.init; Object.assign(T, CLASSES[c.init]); }
    if (c.set) Object.assign(T, c.set);
    if (c.gain) applyGain(T, c.gain);
    const nx = typeof c.next === "function" ? c.next(T) : c.next;
    T.node = nx;
    tr.push(c.t);
    walk(T, tr, out, depth + 1);
  }
}
function applyGain(S, g) { Object.keys(g || {}).forEach(k => { S[k] += g[k]; }); }

/* --- 全量枚举 --- */
const report = { totalPaths: 0, endings: {}, classA: {}, lockedSeen: new Set() };
for (const camp of ["天使联盟", "邪恶联盟"]) {
  for (const cls of Object.keys(CLASSES)) {
    const start = {
      node: "class", camp, cls, flags: {}, auto: {}, ...JSON.parse(JSON.stringify(CLASSES[cls]))
    };
    start.war = CLASSES[cls].war; start.tech = CLASSES[cls].tech; start.gold = CLASSES[cls].gold;
    const out = [];
    walk(start, [], out, 0);
    report.totalPaths += out.length;
    out.forEach(r => {
      const key = cls + "/" + camp + "/" + r.ending;
      report.endings[r.ending] = report.endings[r.ending] || new Set();
      report.endings[r.ending].add(cls + "/" + camp);
      if (r.ending === "A") {
        report.classA[cls] = report.classA[cls] || [];
        report.classA[cls].push({
          path: r.trace.slice(1).join(" → "),
          war: r.S.war, tech: r.S.tech, gold: r.S.gold
        });
      }
    });
  }
}

/* --- §8 四条最优路径复算 --- */
const optimal = [
  { cls: "符文工程师", path: ["荒漠潜行", "背刺首领", "购买 秘银护符（250金）", "加入开荒团", "【机械小鬼·改】"] },
  { cls: "幻影猎手",   path: ["组队练级", "抢怪PK", "购买 符文工具箱（150金）", "加入开荒团", "【陷阱连锁·背刺】"] },
  { cls: "灵甲武僧",   path: ["组队练级", "抢怪PK", "购买 符文工具箱（150金）", "加入开荒团", "【金刚体】"] },
  { cls: "蚀月咒师",   path: ["荒漠潜行", "背刺首领", "购买 符文工具箱（150金）", "加入开荒团", "【蚀月诅咒】"] },
];

let fail = 0;
console.log("== 全路径枚举 ==");
console.log("路径总数:", report.totalPaths);
["A", "B", "C"].forEach(e => {
  const reach = report.endings[e] ? report.endings[e].size : 0;
  const ok = reach > 0;
  if (!ok) fail++;
  console.log(`结局 ${e}: ${ok ? "可达 ✓" : "不可达 ✗"} （覆盖 ${reach} 种 职业/阵营 组合）`);
});

console.log("\n== §8 最优路径终值复算（A 达成需 战≥5 且 巧≥4）==");
optimal.forEach(o => {
  const list = (report.classA[o.cls] || []).filter(r => r.path === o.path.join(" → "));
  if (list.length === 0) {
    // 宽松匹配：A 路径集合中包含该路径前缀即可
    console.log(`✗ ${o.cls}: 最优路径未达成 A！可查路径数=${(report.classA[o.cls] || []).length}`);
    fail++;
  } else {
    const r = list[0];
    const ok = r.war >= 5 && r.tech >= 4;
    if (!ok) fail++;
    console.log(`${ok ? "✓" : "✗"} ${o.cls}: 终值 战${r.war} 巧${r.tech} 金${r.gold}`);
  }
});

console.log("\n== 各职业达成 A 的路径数（应远小于总路径，验证「隐藏」定位）==");
Object.keys(CLASSES).forEach(cls => {
  const n = (report.classA[cls] || []).length;
  console.log(`${cls}: ${n} 条`);
  if (n === 0) fail++;
});

/* --- 文案完整性 --- */
console.log("\n== 文案检查 ==");
Object.keys(NODES).forEach(id => {
  const n = NODES[id];
  if (!n.ending) {
    const t = textOf(n, { camp: "天使联盟", cls: "符文工程师", flags: {} });
    if (!t || t.length < 60) { console.log(`✗ 节点 ${id} 文案过短: ${t.length}字`); fail++; }
  }
});

console.log("\n" + (fail === 0 ? "✅ 全部验证通过" : `❌ ${fail} 项失败`));
process.exit(fail === 0 ? 0 : 1);
