/* ============================================================
 * 《恩泽斯：新人纪元》游戏引擎
 * 渲染 / 判定 / 存档  —— 纯前端，零依赖
 * ============================================================ */
(function () {
  "use strict";

  var CLASSES = window.WORLD.CLASSES;
  var NODES = window.WORLD.NODES;
  var SAVE_KEY = "enzes_save_v1";
  var END_KEY = "enzes_endings_v1";
  var ATTR_NAME = { war: "战力", tech: "巧技", gold: "金币" };

  var S = null;              // 当前游戏状态
  var typing = false;        // 打字机进行中
  var typeTimer = null;
  var fullText = "";

  function $(id) { return document.getElementById(id); }
  function resolvedText(n) {
    return typeof n.text === "function" ? n.text(S) : n.text;
  }

  /* ---------------- 状态与存档 ---------------- */
  function newState() {
    return { node: "intro", camp: "", cls: "", war: 0, tech: 0, gold: 0, flags: {}, auto: {} };
  }
  function isEnding(id) { return NODES[id] && NODES[id].ending; }
  function save() {
    if (isEnding(S.node)) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
    updateFooter();
  }
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function getEndings() {
    try { return JSON.parse(localStorage.getItem(END_KEY)) || []; }
    catch (e) { return []; }
  }
  function addEnding(code) {
    var list = getEndings();
    if (list.indexOf(code) < 0) {
      list.push(code);
      try { localStorage.setItem(END_KEY, JSON.stringify(list)); } catch (e) {}
    }
  }

  /* ---------------- 判定 ---------------- */
  function checkReq(req) {
    if (!req) return { ok: true, lock: "" };
    var missing = [];
    if (req.war && S.war < req.war) missing.push("战力≥" + req.war);
    if (req.tech && S.tech < req.tech) missing.push("巧技≥" + req.tech);
    if (req.gold && S.gold < req.gold) missing.push("金币≥" + req.gold);
    if (req.cls && S.cls !== req.cls) missing.push("限「" + req.cls + "」");
    if (missing.length) return { ok: false, lock: "需要 " + missing.join(" 且 ") };
    return { ok: true, lock: "" };
  }

  /* ---------------- 属性变化（弹跳 +N） ---------------- */
  function applyGain(gain, silent) {
    if (!gain) return;
    Object.keys(gain).forEach(function (k) {
      var d = gain[k];
      if (!d) return;
      S[k] += d;
      if (!silent) floatDelta(k, d);
    });
    updateStatus(true);
  }
  function floatDelta(key, d) {
    var el = $("stat-" + key);
    if (!el) return;
    var tag = document.createElement("span");
    tag.className = "delta " + (d > 0 ? "up" : "down");
    tag.textContent = (d > 0 ? "+" : "") + d + " " + ATTR_NAME[key];
    el.appendChild(tag);
    setTimeout(function () { if (tag.parentNode) tag.parentNode.removeChild(tag); }, 1600);
    el.classList.remove("bump");
    void el.offsetWidth; /* 重触发动画 */
    el.classList.add("bump");
  }

  /* ---------------- 状态栏 ---------------- */
  function updateStatus() {
    $("stat-cls").querySelector(".v").textContent = S.cls || "—";
    $("stat-camp").querySelector(".v").textContent = S.camp || "—";
    $("stat-war").querySelector(".v").textContent = S.war;
    $("stat-tech").querySelector(".v").textContent = S.tech;
    $("stat-gold").querySelector(".v").textContent = S.gold;
  }

  /* ---------------- 公告条 ---------------- */
  var annTimer = null;
  function announce(msg) {
    var bar = $("announce");
    if (!msg) { bar.classList.remove("show"); return; }
    bar.textContent = msg;
    bar.classList.remove("show");
    void bar.offsetWidth;
    bar.classList.add("show");
    clearTimeout(annTimer);
    annTimer = setTimeout(function () { bar.classList.remove("show"); }, 8000);
  }

  /* ---------------- 打字机 ---------------- */
  function typewriter(text, done) {
    clearInterval(typeTimer);
    var box = $("story");
    box.textContent = "";
    fullText = text;
    typing = true;
    $("choices").style.visibility = "hidden";
    var i = 0;
    typeTimer = setInterval(function () {
      box.textContent = text.slice(0, ++i);
      if (i >= text.length) finishType(done);
    }, 30);
    box.onclick = function () { if (typing) finishType(done); };
    function finishType(cb) {
      clearInterval(typeTimer);
      typing = false;
      box.textContent = text;
      $("choices").style.visibility = "visible";
      if (cb) cb();
    }
  }

  /* ---------------- 渲染节点 ---------------- */
  function render(id) {
    var n = NODES[id];
    if (!n) return;
    S.node = id;

    if (n.ending) { renderEnding(n); return; }

    /* 自动收益（如拍卖行系统收购），仅首次进入生效 */
    if (n.autoGain && !S.auto[id]) {
      S.auto[id] = 1;
      applyGain(n.autoGain);
    }
    save();
    updateStatus();

    $("node-title").textContent = n.title;
    announce(n.sysMsg || null);
    typewriter(resolvedText(n), function () { showChoices(n); });
    $("choices").innerHTML = "";
  }

  function showChoices(n) {
    var box = $("choices");
    box.innerHTML = "";
    (n.choices || []).forEach(function (c) {
      if (c.onlyCls && c.onlyCls !== S.cls) return; /* 他职业专属，隐藏 */
      var r = checkReq(c.req);
      var btn = document.createElement("button");
      btn.className = "choice" + (r.ok ? "" : " locked");
      var main = document.createElement("span");
      main.className = "ct";
      main.textContent = "▸ " + c.t;
      btn.appendChild(main);
      if (c.d) {
        var d = document.createElement("span");
        d.className = "cd";
        d.textContent = r.ok ? c.d : c.d + "（" + r.lock + "）";
        btn.appendChild(d);
      } else if (!r.ok) {
        var d2 = document.createElement("span");
        d2.className = "cd";
        d2.textContent = r.lock;
        btn.appendChild(d2);
      }
      btn.onclick = function () {
        if (typing || !r.ok) return;
        pick(c);
      };
      box.appendChild(btn);
    });
  }

  function pick(c) {
    if (c.flag) S.flags[c.flag] = 1;
    if (c.init) {
      S.cls = c.init;
      var b = CLASSES[c.init];
      S.war = b.war; S.tech = b.tech; S.gold = b.gold;
      applyGain({});
    }
    if (c.set) Object.keys(c.set).forEach(function (k) { S[k] = c.set[k]; });
    if (c.gain) applyGain(c.gain);
    if (c.sysOnChoice) announce(c.sysOnChoice);
    var nx = typeof c.next === "function" ? c.next(S) : c.next;
    render(nx);
  }

  /* ---------------- 结局屏 ---------------- */
  function renderEnding(n) {
    addEnding(n.ending);
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    updateFooter();
    announce(n.sysMsg || null);
    updateStatus();

    var list = getEndings();
    var main = $("stage");
    main.innerHTML =
      '<div class="ending">' +
      '  <div class="e-tag">' + n.tag + '</div>' +
      '  <h2 class="e-name">' + n.name + '</h2>' +
      '  <div class="e-rule"></div>' +
      '  <div class="e-text">' + n.text.split("\n\n").map(function (p) {
             return "<p>" + p + "</p>";
           }).join("") + '</div>' +
      '  <div class="e-stats">最终结算 ｜ ' + S.cls + " · " + S.camp +
      " ｜ 战力 " + S.war + " · 巧技 " + S.tech + " · 金币 " + S.gold + '</div>' +
      '  <div class="e-progress">你解锁了 <b>' + list.length + ' / 3</b> 个结局：' +
             ["A", "B", "C"].map(function (code) {
               var name = { A: "排行榜第一人", B: "隐富高手", C: "删号重来" }[code];
               return list.indexOf(code) >= 0 ? name : "？？？";
             }).join(" · ") + '</div>' +
      '  <div class="e-hint">' + (list.indexOf("A") < 0
             ? "提示：首杀后若能以足够的实力接受全服采访……"
             : "每个职业，都藏着一条通往榜首的独有路线。") + '</div>' +
      '  <button class="btn-restart" id="btn-again">再来一局</button>' +
      '</div>';
    $("btn-again").onclick = restart;
  }

  /* ---------------- 顶部操作 ---------------- */
  function restart() {
    S = newState();
    rebuildStage();
    render("intro");
  }
  function rebuildStage() {
    var main = $("stage");
    main.innerHTML =
      '<div id="node-title" class="node-title"></div>' +
      '<div id="story" class="story"></div>' +
      '<div id="choices" class="choices"></div>';
  }
  function continueGame() {
    var sv = loadSave();
    if (!sv) return;
    S = sv;
    rebuildStage();
    render(S.node);
  }
  function updateFooter() {
    var sv = loadSave();
    $("btn-continue").style.display = sv ? "" : "none";
  }

  /* ---------------- 启动 ---------------- */
  document.addEventListener("DOMContentLoaded", function () {
    $("btn-restart").onclick = restart;
    $("btn-continue").onclick = continueGame;
    var sv = loadSave();
    if (sv) { S = sv; render(S.node); }
    else restart();
  });
})();
