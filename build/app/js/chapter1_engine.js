/* ============================================================
 * 《恩泽斯：新人纪元》第一章引擎
 * Roguelike 随机遭遇 + 背景图切换 + 打字机 + 属性系统
 * 纯前端零依赖
 * ============================================================ */
(function () {
  "use strict";

  var D = window.CH1;
  var SAVE_KEY = "enzes_ch1_save_v2";
  var ATTR_NAME = { war: "战力", tech: "巧技", magic: "法术", gold: "金币", rep: "声望", sp: "技能点" };
  var ATTR_KEYS = ["war", "tech", "magic", "gold", "rep", "sp"];

  var S = null;
  var typing = false;
  var typeTimer = null;

  function $(id) { return document.getElementById(id); }

  function resolvedText(node) {
    return typeof node.text === "function" ? node.text(S) : node.text;
  }
  function resolvedChoices(node) {
    return typeof node.choices === "function" ? node.choices(S) : (node.choices || []);
  }

  /* ---------- 随机工具 ---------- */
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pickRandom(arr, n) {
    return shuffle(arr).slice(0, n);
  }

  /* ---------- 状态 ---------- */
  function newState() {
    return {
      phase: "prologue",
      prologueStep: "intro",
      camp: "",
      cls: "",
      war: 0, tech: 0, magic: 0, gold: 0, rep: 0, sp: 0,
      route: "",
      encQueue: [],
      encDone: [],
      marketAvail: [],
      marketBought: [],
      flags: {},
      scene: "login",
      auto: {}
    };
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
    updateFooter();
  }
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  /* ---------- 判定 ---------- */
  function checkReq(req) {
    if (!req) return { ok: true, lock: "" };
    var missing = [];
    if (req.war && S.war < req.war) missing.push("战力≥" + req.war);
    if (req.tech && S.tech < req.tech) missing.push("巧技≥" + req.tech);
    if (req.magic && S.magic < req.magic) missing.push("法术≥" + req.magic);
    if (req.gold && S.gold < req.gold) missing.push("金币≥" + req.gold);
    if (missing.length) return { ok: false, lock: "需要 " + missing.join(" 且 ") };
    return { ok: true, lock: "" };
  }

  /* ---------- 属性变化 ---------- */
  function applyGain(gain, silent) {
    if (!gain) return;
    Object.keys(gain).forEach(function (k) {
      var d = gain[k];
      if (!d) return;
      S[k] = (S[k] || 0) + d;
      if (!silent) floatDelta(k, d);
    });
    updateStatus();
  }

  function floatDelta(key, d) {
    var el = $("stat-" + key);
    if (!el) return;
    var tag = document.createElement("span");
    tag.className = "delta " + (d > 0 ? "up" : "down");
    tag.textContent = (d > 0 ? "+" : "") + d + " " + (ATTR_NAME[key] || key);
    el.appendChild(tag);
    setTimeout(function () { if (tag.parentNode) tag.parentNode.removeChild(tag); }, 1600);
    el.classList.remove("bump");
    void el.offsetWidth;
    el.classList.add("bump");
  }

  /* ---------- 状态栏 ---------- */
  function updateStatus() {
    $("stat-cls").querySelector(".v").textContent = S.cls || "—";
    $("stat-camp").querySelector(".v").textContent = S.camp || "—";
    ATTR_KEYS.forEach(function (k) {
      var el = $("stat-" + k);
      if (el) el.querySelector(".v").textContent = S[k] || 0;
    });
  }

  /* ---------- 背景图 ---------- */
  function setScene(scene) {
    if (S.scene === scene) return;
    S.scene = scene;
    var url = D.SCENES[scene];
    if (!url) return;
    var bg = $("bg-layer");
    var bg2 = $("bg-layer2");

    /* 双层交叉淡入淡出 */
    var active = bg.classList.contains("active") ? bg : bg2;
    var inactive = active === bg ? bg2 : bg;
    inactive.style.backgroundImage = "url('" + url + "')";
    inactive.classList.add("active");
    active.classList.remove("active");
  }

  /* ---------- 公告条 ---------- */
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

  /* ---------- 打字机 ---------- */
  function typewriter(text, done) {
    clearInterval(typeTimer);
    var box = $("story");
    box.textContent = "";
    typing = true;
    $("choices").style.visibility = "hidden";
    var i = 0;
    typeTimer = setInterval(function () {
      box.textContent = text.slice(0, ++i);
      if (i >= text.length) finishType(done);
    }, 28);
    box.onclick = function () { if (typing) finishType(done); };
    function finishType(cb) {
      clearInterval(typeTimer);
      typing = false;
      box.textContent = text;
      $("choices").style.visibility = "visible";
      if (cb) cb();
    }
  }

  /* ---------- 选项渲染 ---------- */
  function showChoices(choices, onPick) {
    var box = $("choices");
    box.innerHTML = "";
    choices.forEach(function (c) {
      /* 职业专属：非本职业直接隐藏 */
      if (c.onlyCls && c.onlyCls !== S.cls) return;

      var r = checkReq(c.req);
      var btn = document.createElement("button");
      btn.className = "choice" + (r.ok ? "" : " locked");
      var main = document.createElement("span");
      main.className = "ct";
      main.textContent = (c.t.indexOf("[") === 0 || c.t.indexOf("【") === 0) ? c.t : "▸ " + c.t;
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
        onPick(c);
      };
      box.appendChild(btn);
    });
  }

  /* ---------- 通用选择处理 ---------- */
  function handleChoice(c, afterFn) {
    if (c.flag) S.flags[c.flag] = 1;
    if (c.set) Object.keys(c.set).forEach(function (k) { S[k] = c.set[k]; });
    if (c.init) {
      S.cls = c.init;
      var b = D.CLASSES[c.init];
      S.war = b.war; S.tech = b.tech; S.magic = b.magic; S.gold = b.gold;
      S.camp = b.camp === "全阵营" ? S.camp : b.camp;
      updateStatus();
    }
    if (c.gain) applyGain(c.gain);
    if (c.sysMsg) announce(c.sysMsg);
    if (c.route) {
      startRoute(c.route);
    } else if (afterFn) {
      afterFn(c);
    }
  }

  /* ============================================================
   * 渲染：序章
   * ============================================================ */
  function renderPrologue() {
    var node = D.PROLOGUE[S.prologueStep];
    if (!node) return;
    setScene(node.scene);
    save();
    updateStatus();
    $("node-title").textContent = node.title;
    announce(node.sysMsg || null);
    $("choices").innerHTML = "";
    typewriter(resolvedText(node), function () {
      showChoices(resolvedChoices(node), function (c) {
        handleChoice(c, function () {
          if (c.set && !c.init) {
            /* 选了阵营，进入选职业 */
            S.prologueStep = "class_select";
            renderPrologue();
          } else if (c.init) {
            /* 选了职业，进入新手镇 */
            enterTown();
          }
        });
      });
    });
  }

  /* ============================================================
   * 渲染：新手镇（路线选择）
   * ============================================================ */
  function enterTown() {
    S.phase = "town";
    renderTown();
  }

  function renderTown() {
    var node = D.TOWN;
    setScene(node.scene);
    save();
    updateStatus();
    $("node-title").textContent = node.title;
    announce(node.sysMsg || null);
    $("choices").innerHTML = "";
    typewriter(resolvedText(node), function () {
      showChoices(node.choices, function (c) {
        handleChoice(c);
      });
    });
  }

  /* ============================================================
   * Roguelike：路线启动 + 随机遭遇
   * ============================================================ */
  function startRoute(routeName) {
    S.phase = "encounter";
    S.route = routeName;
    var pool = D.POOLS[routeName];
    /* 随机抽取 2 个遭遇（不重复） */
    var picked = pickRandom(pool, 2);
    S.encQueue = picked;
    S.encDone = [];
    renderEncounter();
  }

  function renderEncounter() {
    if (S.encQueue.length === 0) {
      /* 遭遇结束，进入拍卖行 */
      enterMarket();
      return;
    }
    var enc = S.encQueue[0];
    setScene(enc.scene);
    save();
    updateStatus();
    $("node-title").textContent = enc.title;
    if (enc.sysMsg) announce(enc.sysMsg);
    else announce(null);
    $("choices").innerHTML = "";
    typewriter(typeof enc.text === "function" ? enc.text(S) : enc.text, function () {
      showChoices(enc.choices, function (c) {
        handleChoice(c, function () {
          /* 记录完成的遭遇 */
          S.encDone.push(enc.title);
          /* 移出队列 */
          S.encQueue.shift();
          /* 进入下一个遭遇或拍卖行 */
          renderEncounter();
        });
      });
    });
  }

  /* ============================================================
   * 拍卖行（随机商品）
   * ============================================================ */
  function enterMarket() {
    S.phase = "market";
    /* 过滤掉职业不匹配的商品 */
    var pool = D.MARKET.items.filter(function (item) {
      return !item.onlyCls || item.onlyCls === S.cls;
    });
    /* 随机抽取 3 件 */
    S.marketAvail = pickRandom(pool, Math.min(3, pool.length));
    S.marketBought = [];
    renderMarket(true);
  }

  function renderMarket(firstTime) {
    var node = D.MARKET;
    setScene(node.scene);

    /* 首次进入时自动收益 */
    if (firstTime && !S.auto["market"]) {
      S.auto["market"] = 1;
      applyGain(node.autoGain);
    }
    save();
    updateStatus();
    $("node-title").textContent = node.title;
    announce(node.sysMsg || null);
    $("choices").innerHTML = "";

    if (firstTime) {
      typewriter(resolvedText(node), function () {
        showMarketChoices();
      });
    } else {
      /* 后续购买不需要重新打字，直接更新选项 */
      showMarketChoices();
    }
  }

  function showMarketChoices() {
    var choices = S.marketAvail.map(function (item) {
      return {
        t: "购买 " + item.name + "（" + item.price + "金）",
        d: item.desc,
        req: { gold: item.price },
        _item: item
      };
    });
    choices.push({ t: "直接回客栈", d: "捂紧钱袋，早点休息" });

    showChoices(choices, function (c) {
      if (c._item) {
        /* 购买商品 */
        applyGain({ gold: -c._item.price });
        applyGain(c._item.gain);
        if (c._item.flag) S.flags[c._item.flag] = 1;
        S.marketBought.push(c._item.name);
        /* 从可选列表中移除 */
        S.marketAvail = S.marketAvail.filter(function (it) { return it !== c._item; });
        /* 重新渲染市场（不重新打字） */
        renderMarket(false);
      } else {
        /* 跳过，进入章节结算 */
        renderChapterEnd();
      }
    });
  }

  /* ============================================================
   * 第一章结算 · 一转
   * ============================================================ */
  function renderChapterEnd() {
    S.phase = "chapter_end";
    var node = D.CHAPTER_END;
    setScene(node.scene);

    /* 一转奖励 */
    if (!S.auto["chapter_end"]) {
      S.auto["chapter_end"] = 1;
      applyGain(node.gain);
    }

    save();
    updateStatus();
    $("node-title").textContent = node.title;
    announce(node.sysMsg || null);

    var text = resolvedText(node);
    $("choices").innerHTML = "";

    typewriter(text, function () {
      showChapterSummary();
    });
  }

  function showChapterSummary() {
    var box = $("choices");
    box.innerHTML = "";

    /* 一转技能解锁提示 */
    var cls = D.CLASSES[S.cls];
    var skillDiv = document.createElement("div");
    skillDiv.className = "skill-unlock";
    skillDiv.innerHTML =
      '<div class="su-title">◆ 一转技能树解锁 ◆</div>' +
      '<div class="su-skill">已掌握：' + cls.skill + ' — ' + cls.skillDesc + '</div>' +
      '<div class="su-sp">获得 2 点技能点（技能树系统将在第二章开放）</div>';
    box.appendChild(skillDiv);

    /* 路线回顾 */
    var routeName = { grind: "组队练级", stealth: "荒漠潜行", mine: "废弃矿洞" }[S.route] || "—";
    var reviewDiv = document.createElement("div");
    reviewDiv.className = "review";
    reviewDiv.innerHTML =
      '<div class="rv-title">— 第一章回顾 —</div>' +
      '<div class="rv-row"><span>路线</span><b>' + routeName + '</b></div>' +
      S.encDone.map(function (t) {
        return '<div class="rv-row"><span>遭遇</span><b>' + t + '</b></div>';
      }).join("") +
      (S.marketBought.length
        ? '<div class="rv-row"><span>购入</span><b>' + S.marketBought.join("、") + '</b></div>'
        : '<div class="rv-row"><span>购入</span><b>—</b></div>') +
      '<div class="rv-row"><span>声望</span><b>' + S.rep + '</b></div>';
    box.appendChild(reviewDiv);

    /* 继续按钮 */
    var btn = document.createElement("button");
    btn.className = "choice next-chapter";
    btn.innerHTML = '<span class="ct">进入第二章 · 暗流涌动 ▸</span>';
    btn.onclick = function () {
      /* 保存进度到全局，供第二章读取 */
      try {
        localStorage.setItem("enzes_ch1_complete", JSON.stringify({
          camp: S.camp, cls: S.cls,
          war: S.war, tech: S.tech, magic: S.magic, gold: S.gold, rep: S.rep, sp: S.sp,
          flags: S.flags, encDone: S.encDone, marketBought: S.marketBought
        }));
      } catch (e) {}
      /* 清除当前存档 */
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      showChapterEndScreen();
    };
    box.appendChild(btn);
  }

  function showChapterEndScreen() {
    var main = $("stage");
    main.innerHTML =
      '<div class="ch-end">' +
      '  <div class="ce-ornament">✦</div>' +
      '  <h2 class="ce-title">第一章 · 崛起之路</h2>' +
      '  <div class="ce-complete">— 完 —</div>' +
      '  <div class="ce-rule"></div>' +
      '  <p class="ce-text">你的恩泽斯传说才刚刚开始。灰烬地窟的大门已经打开，狂龙和花舞已经出发——而你的故事，远比他们精彩。</p>' +
      '  <p class="ce-text">第二章「暗流涌动」即将上线，敬请期待。</p>' +
      '  <div class="ce-hint">进度已自动保存。再次开始将开启新的 Roguelike 遭遇。</div>' +
      '  <button class="btn-restart" id="btn-again">再来一局</button>' +
      '</div>';
    $("btn-again").onclick = restart;
  }

  /* ============================================================
   * 重建舞台 DOM
   * ============================================================ */
  function rebuildStage() {
    var main = $("stage");
    main.innerHTML =
      '<div id="node-title" class="node-title"></div>' +
      '<div id="story" class="story"></div>' +
      '<div id="choices" class="choices"></div>';
  }

  /* ============================================================
   * 主渲染分发
   * ============================================================ */
  function render() {
    switch (S.phase) {
      case "prologue":    renderPrologue();    break;
      case "town":        renderTown();        break;
      case "encounter":   renderEncounter();   break;
      case "market":      renderMarket(false); break;
      case "chapter_end": renderChapterEnd();  break;
    }
  }

  /* ============================================================
   * 重启 / 继续
   * ============================================================ */
  function restart() {
    S = newState();
    rebuildStage();
    renderPrologue();
  }

  function continueGame() {
    var sv = loadSave();
    if (!sv) return;
    S = sv;
    rebuildStage();
    render();
  }

  function updateFooter() {
    var sv = loadSave();
    $("btn-continue").style.display = sv ? "" : "none";
  }

  /* ============================================================
   * 启动
   * ============================================================ */
  document.addEventListener("DOMContentLoaded", function () {
    $("btn-restart").onclick = restart;
    $("btn-continue").onclick = continueGame;
    var sv = loadSave();
    if (sv) { S = sv; rebuildStage(); render(); }
    else restart();
  });

})();
