/* ===== 高考日语 · 独立模块（套卷 / 专项 / 写作 / 错题 / 进度） ===== */
(function () {
  const KEY = "gk_state_v1";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const papers = () => [].concat(window.GK_SIM_PAPERS || [], window.GK_PAPERS || []);
  const paperById = id => papers().find(p => p.id === id);

  function defState() {
    return { results: {}, history: [], wrongs: [], writing: {}, writingCount: 0, drills: {}, secStats: {}, activeExam: null, course: {}, placement: null, examDate: "2027-06-07" };
  }
  let st = (() => { try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); return Object.assign(defState(), o); } catch (e) { return defState(); } })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function toastOk(m) { try { toast(m); } catch (e) {} }

  /* ---------- 试卷展平 ---------- */
  const _flatCache = {};
  function flatPaper(p) {
    if (_flatCache[p.id]) return _flatCache[p.id];
    const items = [], sections = [];
    for (const sec of p.sections) {
      if (sec.key === "writing") continue;
      if (sec.key === "listen") {
        const qs = sec.questions || [];
        if (!qs.length) continue;
        const each = sec.score / qs.length;
        const list = qs.map(q => ({
          qid: p.id + "::listen::" + q.no, pid: p.id, sec: "listen", secName: sec.name, no: q.no,
          kind: "choice", stem: q.stem || "", opts: q.opts || [], ans: q.ans,
          passage: "", t: q.t || "", audio: sec.audio || "", each: each, paperTitle: p.title
        }));
        items.push(...list);
        sections.push({ key: sec.key, name: sec.name.replace(/^第[一二三四]部分\s*/, ""), full: sec.score, items: list });
      } else if (sec.key === "reading") {
        const groups = sec.passages || [];
        const total = groups.reduce((a, g) => a + (g.questions || []).length, 0);
        const each = total ? sec.score / total : 0;
        const list = [];
        groups.forEach((g, gi) => (g.questions || []).forEach(q => {
          list.push({
            qid: p.id + "::reading::" + q.no, pid: p.id, sec: "reading", secName: sec.name, no: q.no,
            kind: "choice", stem: q.stem || "", opts: q.opts || [], ans: q.ans,
            passage: g.text || "", grp: gi, t: "", audio: "", each: each, paperTitle: p.title
          });
        }));
        items.push(...list);
        sections.push({ key: sec.key, name: sec.name.replace(/^第[一二三四]部分\s*/, ""), full: sec.score, items: list });
      } else if (sec.key === "lang") {
        if (sec.questions) {
          const list = (sec.questions || []).map(q => ({
            qid: p.id + "::lang::" + q.no, pid: p.id, sec: "lang", secName: sec.name, no: q.no,
            kind: "choice", stem: q.stem || "", opts: q.opts || [], ans: q.ans,
            passage: "", t: "", audio: "", each: sec.score / Math.max(1, sec.questions.length), paperTitle: p.title
          }));
          items.push(...list);
          sections.push({ key: sec.key, name: sec.name.replace(/^第[一二三四]部分\s*/, ""), full: sec.score, items: list });
        } else if (sec.groups) {
          const list = [];
          const half = sec.score / 2;
          sec.groups.forEach(g => {
            const qs = g.questions || [];
            const each = half / Math.max(1, qs.length);
            qs.forEach(q => {
              if (g.type === "fill") {
                list.push({
                  qid: p.id + "::lang::" + q.no, pid: p.id, sec: "lang", secName: sec.name, no: q.no,
                  kind: "fill", stem: q.stem || ("（" + q.no + "）"), hint: q.hint || "",
                  ans: (q.ans || []), ansText: q.ansText || (q.ans || [])[0] || "",
                  note: q.note || "", opts: [], passage: g.passage || "", t: "", audio: "", each: each, paperTitle: p.title
                });
              } else {
                list.push({
                  qid: p.id + "::lang::" + q.no, pid: p.id, sec: "lang", secName: sec.name, no: q.no,
                  kind: "choice", stem: q.stem || "", opts: q.opts || [], ans: q.ans,
                  passage: g.passage || "", t: "", audio: "", each: each, paperTitle: p.title
                });
              }
            });
          });
          items.push(...list);
          sections.push({ key: sec.key, name: sec.name.replace(/^第[一二三四]部分\s*/, ""), full: sec.score, items: list });
        }
      }
    }
    const objFull = sections.reduce((a, s) => a + s.full, 0);
    const writingSec = p.sections.find(s => s.key === "writing");
    const res = { items: items, sections: sections, objFull: objFull, writingFull: writingSec ? writingSec.score : 0, writing: writingSec || null };
    _flatCache[p.id] = res;
    return res;
  }
  let _idx = null;
  function indexAll() {
    if (_idx) return _idx;
    _idx = {};
    papers().forEach(p => flatPaper(p).items.forEach(it => { _idx[it.qid] = it; }));
    return _idx;
  }

  function normFill(s) { return String(s == null ? "" : s).replace(/[\s　]/g, "").replace(/[・ー－\-]/g, m => m === "・" ? "" : m).trim(); }
  function checkAns(it, val) {
    if (it.kind === "fill") {
      const v = normFill(val);
      if (!v) return false;
      const acc = Array.isArray(it.ans) ? it.ans : [it.ans];
      return acc.some(a => normFill(a) === v);
    }
    return val === it.ans;
  }
  function correctText(it) {
    if (it.kind === "fill") return (Array.isArray(it.ans) ? it.ans : [it.ans]).join(" / ");
    return "ABCD"[it.ans] + ". " + (it.opts[it.ans] || "");
  }
  function fmtTime(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return pad(Math.floor(s / 60)) + ":" + pad(s % 60);
  }
  function daysTo(dateStr) {
    const e = new Date(dateStr + "T00:00:00");
    const n = new Date(today() + "T00:00:00");
    return Math.max(0, Math.round((e - n) / 864e5));
  }

  /* ---------- 运行器状态 ---------- */
  let run = null, runTimer = null;
  function stopTimer() { if (runTimer) { clearInterval(runTimer); runTimer = null; } }
  function startRun(opts) {
    stopTimer();
    try { if (typeof stopSpeak === "function") stopSpeak(); } catch (e) {}
    run = {
      items: opts.items, mode: opts.mode || "practice", pid: opts.pid || "", title: opts.title || "",
      drill: opts.drill || "", i: opts.i || 0, answers: Object.assign({}, opts.answers || {}), startAt: opts.startedAt || Date.now(),
      endsAt: opts.endsAt || (opts.minutes ? Date.now() + opts.minutes * 60000 : 0), finished: false, min: !!opts.min,
      courseKey: opts.courseKey || "", placement: !!opts.placement
    };
    run.items.forEach((it, idx) => { if (opts.label) it.label = idx + 1; else it.label = it.no; });
    if (run.mode === "exam") syncActive();
    if (run.mode === "exam") {
      runTimer = setInterval(() => {
        if (!run || run.finished) return;
        const left = Math.max(0, run.endsAt - Date.now());
        const el = document.getElementById("gk-timer");
        if (el) el.textContent = "⏱ " + fmtTime(left);
        if (left <= 0) { stopTimer(); gkSubmit(true); }
      }, 500);
    }
    renderRun();
  }
  function renderRun() {
    const r = run;
    if (!r) return;
    const it = r.items[r.i];
    const total = r.items.length;
    const answeredN = Object.keys(r.answers).length;
    const left = r.mode === "exam" ? Math.max(0, r.endsAt - Date.now()) : 0;
    let head = '<div class="gk-runhead pixel-panel">'
      + '<div class="gk-runhead-l"><div class="gk-run-title">' + esc(r.title) + '</div>'
      + '<div class="gk-run-sub">' + (r.mode === "exam" ? "全真模考 · 交卷后统一评分" : "练习模式 · 选完立刻看解析") + ' · 第 ' + (r.i + 1) + ' / ' + total + ' 题 · 已答 ' + answeredN + '</div></div>';
    if (r.mode === "exam") head += '<div class="gk-timer" id="gk-timer">⏱ ' + fmtTime(left) + '</div>';
    head += '<button class="pixel-btn small ' + (r.mode === "exam" ? "red" : "ghost") + '" onclick="gkSubmit()">' + (r.mode === "exam" ? "交卷" : "结束练习") + '</button></div>';
    const map = r.items.map((x, idx) => '<button class="gk-qn' + (idx === r.i ? " cur" : "") + (r.answers[x.qid] != null ? " done" : "") + '" onclick="gkJump(' + idx + ')">' + x.label + '</button>').join("");
    h(head + '<div class="gk-qnav">' + map + '</div><div id="gk-qbody" class="gk-qbody">' + renderItem(it) + '</div>');
  }
  function renderItem(it) {
    const r = run;
    const val = r.answers[it.qid];
    const practice = r.mode === "practice";
    const answered = practice && val != null;
    let html = '<div class="pixel-panel gk-qcard">';
    html += '<div class="gk-qmeta"><span class="badge gold">' + esc(it.secName || "") + '</span>' +
      (it.no ? '<span class="badge">第 ' + it.no + ' 题</span>' : '') +
      (it.kind === "fill" ? '<span class="badge blue">语法填空</span>' : '') + '</div>';
    if (it.passage) html += '<div class="gk-passage">' + esc(it.passage) + '</div>';
    if (it.sec === "listen") {
      html += '<div class="gk-audio">';
      if (it.audio) html += '<audio class="gk-audio-el" controls preload="none" src="' + esc(it.audio) + '"></audio>';
      if (it.t) html += '<button class="pixel-btn small blue" onclick="gkPlay(0.95)">▶ 播放录音（AI朗读）</button><button class="pixel-btn small ghost" onclick="gkPlay(0.68)">慢速重听</button>';
      if (!it.audio && !it.t) html += '<span class="gk-note">本题暂无原声/原文，可先根据选项作答</span>';
      html += '</div>';
    }
    const stem = it.kind === "fill" ? (it.stem || ("（" + it.no + "）")) : (it.stem || ("（" + it.no + "）に入る最もよいものはどれか。"));
    html += '<div class="gk-stem">' + esc(stem) + '</div>';
    if (it.kind === "fill") {
      html += '<div class="gk-fill-row"><input class="gk-fill-input" id="gk-fill-input" type="text" autocomplete="off" spellcheck="false" value="' + (val != null ? esc(val) : '') + '" placeholder="填写正确形式（假名/汉字）"' + (answered ? ' disabled' : '') + '>';
      if (!answered) html += '<button class="pixel-btn primary" onclick="gkFillSubmit()">确认</button>';
      html += '</div>';
    } else {
      html += '<div class="gk-opts">' + (it.opts || []).map((o, idx) => {
        let cls = "gk-opt";
        if (practice && answered) { if (idx === it.ans) cls += " correct"; else if (idx === val) cls += " wrong"; }
        else if (val === idx) cls += " sel";
        return '<button class="' + cls + '" onclick="gkPick(' + idx + ')"' + (answered ? ' disabled' : '') + '><span class="gk-letter">' + "ABCD"[idx] + '</span><span>' + esc(o) + '</span></button>';
      }).join("") + '</div>';
    }
    if (answered) {
      const ok = checkAns(it, val);
      html += '<div class="gk-fb ' + (ok ? "ok" : "bad") + '">' + (ok ? "✅ 回答正确！" : "❌ 答错了，正确答案：" + esc(correctText(it))) + '</div>';
      if (it.kind === "fill" && it.note) html += '<div class="gk-note">' + esc(it.note) + '</div>';
      if (it.t && it.sec === "listen") html += '<details class="gk-trans"><summary>查看听力原文</summary><div class="gk-trans-body">' + esc(it.t) + '</div></details>';
    }
    html += '<div class="gk-navrow">';
    if (r.i > 0) html += '<button class="pixel-btn ghost" onclick="gkPrev()">← 上一题</button>';
    if (r.i < r.items.length - 1) html += '<button class="pixel-btn primary" onclick="gkNext()">下一题 →</button>';
    else html += '<button class="pixel-btn ' + (r.mode === "exam" ? "red" : "primary") + '" onclick="gkSubmit()">' + (r.mode === "exam" ? "交卷查看成绩" : "完成练习") + '</button>';
    html += '</div></div>';
    return html;
  }
  function gkPlay(rate) {
    const it = run && run.items[run.i];
    if (!it || !it.t) { toastOk("本题没有原文，可先播放原声音频"); return; }
    try { speakDialogue(it.t, rate || 0.95); } catch (e) { toastOk("播放失败，请确认系统有日语语音包"); }
  }
  function gkPick(idx) {
    if (!run) return;
    const it = run.items[run.i];
    if (run.mode === "practice" && run.answers[it.qid] != null) return;
    run.answers[it.qid] = idx;
    if (run.mode === "practice") {
      const ok = checkAns(it, idx);
      try { beep(ok ? "ok" : "bad"); } catch (e) {}
      if (!ok) addWrong(it); else removeWrong(it.qid);
    }
    syncActive();
    renderRun();
  }
  function gkFillSubmit() {
    if (!run) return;
    const it = run.items[run.i];
    const inp = document.getElementById("gk-fill-input");
    if (!inp) return;
    const v = inp.value.trim();
    if (!v) { toastOk("请先填写答案"); return; }
    run.answers[it.qid] = v;
    if (run.mode === "practice") {
      const ok = checkAns(it, v);
      try { beep(ok ? "ok" : "bad"); } catch (e) {}
      if (!ok) addWrong(it); else removeWrong(it.qid);
    }
    syncActive();
    renderRun();
  }
  function gkJump(i) { if (!run) return; if (i >= 0 && i < run.items.length) { run.i = i; syncActive(); renderRun(); } }
  function gkPrev() { if (run && run.i > 0) { run.i--; syncActive(); renderRun(); } }
  function gkNext() { if (run && run.i < run.items.length - 1) { run.i++; syncActive(); renderRun(); } }
  function addWrong(it) {
    let w = st.wrongs.find(x => x.qid === it.qid);
    if (!w) { st.wrongs.unshift({ qid: it.qid, pid: it.pid, sec: it.sec, no: it.no, stem: it.stem, opts: it.opts, ans: it.ans, kind: it.kind, date: today() }); }
    else w.date = today();
    st.wrongs = st.wrongs.slice(0, 300);
    save();
  }
  function removeWrong(qid) {
    const i = st.wrongs.findIndex(x => x.qid === qid);
    if (i >= 0) { st.wrongs.splice(i, 1); save(); return true; }
    return false;
  }
  function syncActive() {
    if (!run || run.mode !== "exam" || !run.pid) return;
    st.activeExam = { pid: run.pid, title: run.title, qids: run.items.map(x => x.qid), answers: run.answers, i: run.i, endsAt: run.endsAt, startedAt: run.startAt };
    save();
  }

  /* ---------- 交卷 / 结算 ---------- */
  function gkSubmit(auto) {
    if (!run || run.finished) return;
    const r = run;
    if (r.mode === "exam" && !auto) {
      const un = r.items.length - Object.keys(r.answers).length;
      if (!confirm("确定交卷吗？" + (un > 0 ? "还有 " + un + " 题未作答。" : "所有题都已作答。"))) return;
    }
    stopTimer();
    try { if (typeof stopSpeak === "function") stopSpeak(); } catch (e) {}
    r.finished = true;
    const secMap = {};
    let total = 0, objFull = 0, correct = 0, totalQ = 0;
    const wrongList = [];
    const ssAll = st.secStats = st.secStats || {};
    r.items.forEach(it => {
      const val = r.answers[it.qid];
      const ok = val != null && checkAns(it, val);
      const sk = it.sec;
      if (!secMap[sk]) secMap[sk] = { key: sk, name: it.secName, correct: 0, total: 0, score: 0, full: 0 };
      secMap[sk].total++; secMap[sk].full += it.each || 0;
      objFull += it.each || 0; totalQ++;
      const s1 = ssAll[sk] || (ssAll[sk] = { n: 0, ok: 0 });
      s1.n++; if (ok) s1.ok++;
      if (ok) { secMap[sk].correct++; secMap[sk].score += it.each || 0; correct++; total += it.each || 0; removeWrong(it.qid); }
      else {
        if (val != null || r.mode === "exam") wrongList.push({ it: it, val: val, ok: false });
        if (val != null) addWrong(it);
      }
    });
    total = Math.round(total * 10) / 10; objFull = Math.round(objFull * 10) / 10;
    const secArr = Object.values(secMap).map(s => ({ key: s.key, name: s.name, correct: s.correct, total: s.total, score: Math.round(s.score * 10) / 10, full: Math.round(s.full * 10) / 10 }));

    if (r.mode === "exam" && r.pid) {
      const p = paperById(r.pid);
      const rec = st.results[r.pid] || { attempts: 0, best: 0 };
      rec.attempts++;
      rec.last = total; rec.lastFull = objFull; rec.lastAt = today();
      rec.lastSections = secArr;
      if (total > (rec.best || 0)) { rec.best = total; rec.bestFull = objFull; rec.bestAt = today(); rec.bestSections = secArr; }
      st.results[r.pid] = rec;
      st.history.unshift({ d: today(), pid: r.pid, title: p ? p.title : r.title, score: total, full: objFull });
      st.history = st.history.slice(0, 40);
      st.activeExam = null;
      save();
      // result page
      let html = '<div class="sec-title">📊 模考成绩 · ' + esc(p ? p.title : r.title) + '</div>';
      html += '<div class="pixel-panel gk-result">';
      html += '<div class="gk-bigscore">' + total + '<span> / ' + objFull + '</span></div>';
      html += '<p class="gk-result-sub">客观题得分（全卷 150 分中，写作 ' + (p ? flatPaper(p).writingFull : 0) + ' 分需单独练习/自评） · 正确率 ' + Math.round(correct / Math.max(1, totalQ) * 100) + '%</p>';
      html += '<div class="gk-secgrid">' + secArr.map(s => '<div class="gk-secbox"><b>' + esc(s.name) + '</b><span>' + s.score + ' / ' + s.full + ' 分</span><small>答对 ' + s.correct + ' / ' + s.total + '</small></div>').join("") + '</div>';
      html += '<div class="gk-navrow"><button class="pixel-btn primary" onclick="location.hash=\'#/gk/papers\'">返回套卷列表</button>';
      html += '<button class="pixel-btn ghost" onclick="gkStartExam(\'' + r.pid + '\')">再考一次</button>';
      html += '<button class="pixel-btn ghost" onclick="location.hash=\'#/gk/writing/' + r.pid + '\'">去写作文</button></div>';
      html += '</div>';
      html += renderReview(wrongList, r);
      h(html);
      window.scrollTo(0, 0);
      return;
    }
    // practice / drill finish
    const cat = r.drill || "practice";
    if (r.drill) {
      const d = st.drills[cat] || { n: 0, ok: 0 };
      d.n += totalQ; d.ok += correct; st.drills[cat] = d; save();
    }
    const answeredN = r.items.filter(x => r.answers[x.qid] != null).length;
    const shownN = Math.max(1, answeredN);
    if (r.courseKey) {
      const pct = Math.round(correct / Math.max(1, totalQ) * 100);
      const cmap = st.course = st.course || {};
      const c = cmap[r.courseKey] || { best: 0, attempts: 0, passed: false };
      c.attempts = (c.attempts || 0) + 1; c.last = pct;
      if (pct > (c.best || 0)) c.best = pct;
      if (pct >= 60) c.passed = true;
      cmap[r.courseKey] = c; save();
    }
    let placeHtml = "";
    if (r.placement) {
      const acc = {}, tot = {};
      r.items.forEach(it => { const k = it.stage || "s0"; tot[k] = (tot[k] || 0) + 1; const ok = r.answers[it.qid] != null && checkAns(it, r.answers[it.qid]); if (ok) acc[k] = (acc[k] || 0) + 1; });
      const rate = k => (acc[k] || 0) / Math.max(1, tot[k] || 1);
      let rec = "s0";
      if (rate("s0") >= 0.6) { rec = "s1"; if (rate("s1") >= 0.6) { rec = "s2"; if (rate("s2") >= 0.6) rec = "s3"; } }
      st.placement = { stage: rec, score: correct, total: totalQ, at: today() };
      save();
      placeHtml = '<div class="pixel-panel gk-placement-res"><div class="gk-advice-t">🎓 分级测试结果</div><p>答对 ' + correct + ' / ' + totalQ + ' 题，推荐你从 <b>' + (STAGE_NAME[rec] || rec) + '</b> 阶段开始。</p><div class="gk-navrow">' + (rec === "s3" ? '<button class="pixel-btn primary small" onclick="location.hash=\'#/gk/papers\'">去刷真题</button>' : '<button class="pixel-btn primary small" onclick="location.hash=\'#/gk/stage/' + rec + '\'">进入' + (STAGE_NAME[rec] || rec) + '</button>') + '<button class="pixel-btn ghost small" onclick="location.hash=\'#/gk/course\'">看全部阶段</button></div></div>';
    }
    let html = '<div class="sec-title">' + (r.mode === "practice" ? "✅ 练习完成" : "✅ 完成") + ' · ' + esc(r.title) + '</div>';
    html += '<div class="pixel-panel gk-result"><div class="gk-bigscore">' + correct + '<span> / ' + shownN + '（已答）</span></div>';
    html += '<p class="gk-result-sub">本组共 ' + totalQ + ' 题 · 已答 ' + answeredN + ' 题 · 答对 ' + correct + ' 题 · 正确率 ' + Math.round(correct / shownN * 100) + '%</p>';
    html += '<div class="gk-navrow"><button class="pixel-btn primary" onclick="location.hash=\'#/gk\'">返回高考首页</button>';
    if (r.pid && paperById(r.pid)) html += '<button class="pixel-btn ghost" onclick="location.hash=\'#/gk/paper/' + r.pid + '\'">返回套卷</button>';
    html += '</div></div>';
    html += placeHtml;
    html += renderReview(wrongList, r);
    h(html);
    window.scrollTo(0, 0);
  }

  function renderReview(wrongList, r) {
    if (!wrongList.length) return '<div class="pixel-panel mt"><p class="center" style="color:var(--green)">🎉 全对！本场没有错题</p></div>';
    let html = '<div class="sec-title">📝 错题回顾（' + wrongList.length + ' 题）</div><div class="gk-review">';
    wrongList.forEach((w, idx) => {
      const it = w.it;
      const my = w.val == null ? "未作答" : (it.kind === "fill" ? w.val : "ABCD"[w.val] + ". " + (it.opts[w.val] || ""));
      html += '<div class="pixel-panel gk-revitem">';
      html += '<div class="gk-qmeta"><span class="badge gold">' + esc(it.secName || "") + '</span><span class="badge">第 ' + (it.no || (idx + 1)) + ' 题</span>' + (it.paperTitle ? '<span class="badge">' + esc(it.paperTitle) + '</span>' : '') + '</div>';
      html += '<div class="gk-rev-q">' + esc(it.stem || ("（" + it.no + "）")) + '</div>';
      if (it.opts && it.opts.length) html += '<div class="gk-rev-opts">' + it.opts.map((o, i) => '<span class="' + (i === it.ans ? "ans" : (w.val === i ? "mine" : "")) + '">' + "ABCD"[i] + ". " + esc(o) + '</span>').join("") + '</div>';
      html += '<div class="gk-rev-line">你的答案：<b class="bad">' + esc(my) + '</b>　正确答案：<b class="ok">' + esc(correctText(it)) + '</b></div>';
      if (it.note) html += '<div class="gk-note">' + esc(it.note) + '</div>';
      if (it.t) html += '<details class="gk-trans"><summary>查看听力原文</summary><div class="gk-trans-body">' + esc(it.t) + '</div></details>';
      if (it.passage) html += '<details class="gk-trans"><summary>查看阅读材料</summary><div class="gk-trans-body">' + esc(it.passage) + '</div></details>';
      html += '</div>';
    });
    html += '</div>';
    return html;
  }

  /* ---------- 首页 ---------- */
  const NAVS = {
    home: '<a href="#/gk">高考首页</a>',
    papers: '<a href="#/gk/papers">真题套卷</a>',
    drill: '<a href="#/gk/drill">专项训练</a>',
    writing: '<a href="#/gk/writing">写作</a>',
    wrong: '<a href="#/gk/wrong">错题本</a>',
    progress: '<a href="#/gk/progress">进度</a>'
  };

  function gkHome() {
    const all = papers();
    const reals = (window.GK_PAPERS || []);
    const totalQ = all.reduce((a, p) => a + flatPaper(p).items.length, 0);
    const donePapers = Object.keys(st.results).length;
    const att = Object.values(st.results).reduce((a, r) => a + (r.attempts || 0), 0);
    const dl = daysTo(st.examDate || "2027-06-07");
    const rec = reals.find(p => !st.results[p.id]) || reals[0] || all[0];
    const ss0 = st.secStats || {};
    const SNAME = { listen: "听力", reading: "阅读", lang: "语言运用" };
    let html = '';
    html += '<div class="gk-hero pixel-panel">';
    html += '<div class="gk-hero-badge">GAOKAO JAPANESE · 高考日语</div>';
    html += '<h1 class="gk-hero-title">高考日语 <span>冲刺站</span></h1>';
    html += '<p class="gk-hero-sub">历年真题套卷 · 听力训练 · 语言运用 · 阅读理解 · 写作 —— 按高考 150 分制全部重排</p>';
    html += '<div class="gk-hero-stats">';
    html += '<div class="gk-hstat"><b>' + dl + '</b><span>距离高考（' + esc(st.examDate || "2027-06-07") + '）</span></div>';
    html += '<div class="gk-hstat"><b>' + reals.length + '</b><span>套历年真题</span></div>';
    html += '<div class="gk-hstat"><b>' + ((window.GK_SIM_PAPERS || []).length) + '</b><span>套原创模拟</span></div>';
    html += '<div class="gk-hstat"><b>' + totalQ + '</b><span>道可刷题目</span></div>';
    html += '</div></div>';

    if (st.activeExam && st.activeExam.qids && st.activeExam.qids.length) {
      const ae = st.activeExam;
      const an = Object.keys(ae.answers || {}).length;
      html += '<div class="pixel-panel gk-resume"><div><b>⏸ 上次模考未交卷</b><span>' + esc(ae.title || "") + ' · 已答 ' + an + ' / ' + ae.qids.length + ' 题</span></div><div class="gk-navrow" style="margin-top:0"><button class="pixel-btn primary small" onclick="gkResumeExam()">继续作答</button><button class="pixel-btn ghost small" onclick="gkDiscardExam()">放弃</button></div></div>';
    }
    const ks = Object.keys(ss0).filter(k => SNAME[k] && ss0[k].n >= 3);
    if (ks.length) {
      const worst = ks.slice().sort((a, b) => (ss0[a].ok / ss0[a].n) - (ss0[b].ok / ss0[b].n))[0];
      const acc = Math.round(ss0[worst].ok / ss0[worst].n * 100);
      html += '<div class="pixel-panel gk-advice"><div class="gk-advice-t">🔍 智能诊断</div><p>当前最薄弱板块：<b>' + SNAME[worst] + '</b>（累计正确率 ' + acc + '%）。建议先做一组「' + SNAME[worst] + '专项训练」，再回到整卷模考。' + ((st.wrongs || []).length ? ' 错题本还有 ' + st.wrongs.length + ' 道题待复习。' : '') + '</p><div class="gk-navrow"><button class="pixel-btn small primary" onclick="gkStartDrill(\'' + worst + '\')">去练' + SNAME[worst] + '</button>';
      if ((st.wrongs || []).length) html += '<button class="pixel-btn small ghost" onclick="location.hash=\'#/gk/wrong\'">看错题本</button>';
      html += '</div></div>';
    } else {
      html += '<div class="pixel-panel gk-advice"><div class="gk-advice-t">🔍 智能诊断</div><p>还没有足够的做题数据。建议先做一套真题（如 2026 年卷）或任意一个专项训练，系统会根据你的正确率给出薄弱项诊断与练习建议。</p></div>';
    }

    html += '<div class="sec-title">🧭 学习路径 · 按阶段从入门到实战</div>';
    html += stageCardsHtml();
    html += placementMini();
    html += '<div class="gk-grid gk-grid-2">';
    html += '<div class="pixel-panel gk-feature" onclick="location.hash=\'#/gk/papers\'"><div class="gk-ft-ico">📚</div><h3>历年真题套卷</h3><p>2015–2026 年高考日语全国卷（含 2026 回忆整理版 + 2024/2025 新题型），整卷模考或分节刷题</p><span class="gk-ft-go">进入套卷 →</span></div>';
    html += '<div class="pixel-panel gk-feature" onclick="location.hash=\'#/gk/drill\'"><div class="gk-ft-ico">🎯</div><h3>分项专项训练</h3><p>听力专项（含音频/原文）· 语言运用（完形/语法填空）· 阅读 · 写作，哪里弱练哪里</p><span class="gk-ft-go">开始专项 →</span></div>';
    html += '<div class="pixel-panel gk-feature" onclick="location.hash=\'#/gk/progress\'"><div class="gk-ft-ico">📊</div><h3>学习进度</h3><p>已做 ' + donePapers + ' 套卷 · ' + att + ' 次模考记录 · ' + st.wrongs.length + ' 道错题待复习</p><span class="gk-ft-go">查看进度 →</span></div>';
    html += '<div class="pixel-panel gk-feature" onclick="location.hash=\'#/gk/writing\'"><div class="gk-ft-ico">✍️</div><h3>写作专项</h3><p>历年真题作文题 + 参考范文，小作文 10 分 + 大作文 30 分，在线写作并保存草稿</p><span class="gk-ft-go">去写作文 →</span></div>';
    html += '</div>';

    if (rec) {
      const f = flatPaper(rec);
      html += '<div class="pixel-panel gk-next">';
      html += '<div class="sec-title" style="margin-top:0">🚀 今日推荐</div>';
      html += '<p style="font-size:16px">还没做完 <b style="color:var(--gold)">' + esc(rec.title) + '</b>（' + f.items.length + ' 题 · 客观题 ' + f.objFull + ' 分）</p>';
      html += '<p class="gk-note">' + esc(rec.source || "") + '</p>';
      html += '<div class="gk-navrow"><button class="pixel-btn primary" onclick="gkStartExam(\'' + rec.id + '\')">▶ 开始整卷模考（120分钟）</button>';
      html += '<button class="pixel-btn ghost" onclick="location.hash=\'#/gk/paper/' + rec.id + '\'">分节练习</button></div></div>';
    }

    html += '<div class="pixel-panel gk-struct"><div class="sec-title" style="margin-top:0">📋 高考日语题型结构（满分150 · 120分钟）</div>';
    html += '<div class="gk-struct-grid">';
    html += '<div><b>第一部分 听力</b><span>20题 · 30分（每题1.5）</span></div>';
    html += '<div><b>第二部分 阅读</b><span>20题 · 50分（每题2.5）</span></div>';
    html += '<div><b>第三部分 语言运用</b><span>完形10题 + 语法填空10题 · 30分</span></div>';
    html += '<div><b>第四部分 写作</b><span>小作文 10分 + 大作文 30分 · 40分</span></div>';
    html += '</div><p class="gk-note">2015–2023 年为旧题型（听力30 + 知识运用40 + 阅读50 + 写作30），2024 年起改为新题型（上述结构）。</p></div>';
    h(html);
    window.scrollTo(0, 0);
  }

  /* ---------- 真题列表 ---------- */
  function gkPapers() {
    const all = papers();
    const reals = (window.GK_PAPERS || []).slice();
    const sims = (window.GK_SIM_PAPERS || []);
    let html = '<div class="sec-title">📚 高考日语真题套卷 · 历年</div>';
    html += '<p class="gk-tip">2015–2026 共 ' + reals.length + ' 套真题 + ' + sims.length + ' 套原创模拟。点击「整卷模考」按 120 分钟计时作答；「分节练习」则即时判分看解析。</p>';
    const renderCard = (p, isSim) => {
      const f = flatPaper(p);
      const rec = st.results[p.id];
      const fmtTag = isSim ? "原创模拟" : (p.format === "new" ? "新题型" : "旧题型");
      let html = '<div class="pixel-panel gk-paper' + (isSim ? " sim" : "") + '">';
      html += '<div class="gk-paper-top"><div class="gk-paper-year">' + (isSim ? "模拟" : p.year) + '</div><div class="gk-paper-info"><h3>' + esc(p.title) + '</h3><div class="gk-tags"><span class="badge gold">' + fmtTag + '</span><span class="badge">' + f.items.length + ' 题</span><span class="badge">客观题 ' + f.objFull + ' 分</span>' + (f.writing ? '<span class="badge blue">写作 ' + f.writingFull + ' 分</span>' : '') + '</div></div>';
      if (rec && rec.best != null) html += '<div class="gk-best">最高 <b>' + rec.best + '</b> / ' + (rec.bestFull || f.objFull) + '</div>';
      html += '</div>';
      html += '<p class="gk-paper-src">' + esc(p.note || p.source || "") + '</p>';
      html += '<div class="gk-paper-actions">';
      if (f.items.length) html += '<button class="pixel-btn primary" onclick="gkStartExam(\'' + p.id + '\')">▶ 整卷模考（120分钟）</button>';
      html += '<button class="pixel-btn ghost" onclick="location.hash=\'#/gk/paper/' + p.id + '\'">分节练习</button>';
      if (f.writing) html += '<button class="pixel-btn ghost" onclick="location.hash=\'#/gk/writing/' + p.id + '\'">✍️ 写作</button>';
      html += '</div></div>';
      return html;
    };
    if (sims.length) {
      html += '<div class="sec-title" style="margin-top:20px">🧪 原创全真模拟</div><div class="gk-paper-grid">' + sims.map(p => renderCard(p, true)).join("") + '</div>';
    }
    html += '<div class="sec-title" style="margin-top:20px">🏛 历年真题（2015–2026）</div><div class="gk-paper-grid">';
    html += reals.slice().sort((a, b) => b.year - a.year).map(p => renderCard(p, false)).join("");
    html += '</div>';
    h(html);
    window.scrollTo(0, 0);
  }

  /* ---------- 套卷详情 ---------- */
  function gkPaperDetail(id) {
    const p = paperById(id);
    if (!p) { gkPapers(); return; }
    const f = flatPaper(p);
    const rec = st.results[p.id];
    let html = '<div class="gk-back"><a href="#/gk/papers">← 返回套卷列表</a></div>';
    html += '<div class="sec-title">' + esc(p.title) + '</div>';
    html += '<div class="pixel-panel"><p>' + esc(p.note || "") + '</p><p class="gk-note">' + esc(p.source || "") + '</p>';
    if (rec) html += '<p class="gk-note">已模考 ' + rec.attempts + ' 次 · 最高 ' + rec.best + '/' + (rec.bestFull || f.objFull) + ' · 最近 ' + rec.last + '/' + rec.lastFull + '</p>';
    html += '<div class="gk-navrow">' + (f.items.length ? '<button class="pixel-btn primary" onclick="gkStartExam(\'' + p.id + '\')">▶ 整卷模考（120分钟）</button>' : '') + '</div></div>';
    html += '<div class="gk-seclist">';
    f.sections.forEach(s => {
      html += '<div class="pixel-panel gk-seccard"><div><h3>' + esc(s.name) + '</h3><p class="gk-note">' + s.items.length + ' 题 · 共 ' + s.full + ' 分</p></div>';
      html += '<button class="pixel-btn blue small" onclick="gkStartSection(\'' + p.id + '\',\'' + s.key + '\')">练习本节</button></div>';
    });
    if (f.writing) {
      html += '<div class="pixel-panel gk-seccard"><div><h3>写作</h3><p class="gk-note">满分 ' + f.writingFull + ' 分 · 小作文 + 大作文' + (f.writing.sampleText ? ' · 含范文' : '') + '</p></div>';
      html += '<button class="pixel-btn blue small" onclick="location.hash=\'#/gk/writing/' + p.id + '\'">去写作</button></div>';
    }
    html += '</div>';
    // paper history
    const hist = st.history.filter(x => x.pid === id);
    if (hist.length) {
      html += '<div class="pixel-panel mt"><div class="sec-title" style="margin-top:0">本卷模考记录</div><ul class="gk-hist">' + hist.map(x => '<li>' + esc(x.d) + ' · <b>' + x.score + '</b> / ' + x.full + '</li>').join("") + '</ul></div>';
    }
    h(html);
    window.scrollTo(0, 0);
  }
  function gkStartExam(pid) {
    const p = paperById(pid); if (!p) return;
    const f = flatPaper(p);
    if (!f.items.length) { toastOk("这套卷暂无可用题目"); return; }
    if (st.activeExam && !confirm("有未交卷的模考（" + (st.activeExam.title || "") + "），重新开始将放弃它。继续？")) return;
    startRun({ items: f.items, mode: "exam", pid: pid, title: p.title + " · 全真模考", minutes: 120 });
  }
  function gkResumeExam() {
    const ae = st.activeExam;
    if (!ae || !ae.qids || !ae.qids.length) { toastOk("没有可继续的模考"); return; }
    const idx = indexAll();
    const items = ae.qids.map(q => idx[q]).filter(Boolean);
    if (!items.length) { st.activeExam = null; save(); gkHome(); return; }
    startRun({ items: items, mode: "exam", pid: ae.pid, title: ae.title, startedAt: ae.startedAt, endsAt: ae.endsAt, answers: ae.answers || {}, i: ae.i || 0 });
  }
  function gkDiscardExam() {
    if (!confirm("放弃后本次模考进度将丢失，确定吗？")) return;
    st.activeExam = null; save(); gkHome();
  }
  function gkStartSection(pid, secKey) {
    const p = paperById(pid); if (!p) return;
    const f = flatPaper(p);
    const s = f.sections.find(x => x.key === secKey);
    if (!s || !s.items.length) { toastOk("本节暂无题目"); return; }
    startRun({ items: s.items.slice(), mode: "practice", pid: pid, title: p.title + " · " + s.name, drill: "" });
  }

  /* ---------- 专项训练 ---------- */
  function gkDrillHub() {
    const d = st.drills || {};
    let html = '<div class="sec-title">🎯 专项训练</div><p class="gk-tip">按题型抽题，做完立即看答案与原文解析。所有题目来自历年真题 + 原创模拟。</p><div class="gk-grid gk-grid-2">';
    const card = (cat, ico, title, desc) => '<div class="pixel-panel gk-feature" onclick="gkStartDrill(\'' + cat + '\')"><div class="gk-ft-ico">' + ico + '</div><h3>' + title + '</h3><p>' + desc + '</p><span class="gk-ft-go">开始训练 →</span></div>';
    html += card("listen", "🎧", "听力专项", "随机抽 10 题听力真题（含真题原声/AI 朗读）");
    html += card("lang", "📝", "语言运用专项", "完形填空 + 知识运用 随机 10 题，练语法与词汇");
    html += card("reading", "📚", "阅读理解专项", "随机抽 1 篇真题阅读 + 5 题，练长文理解");
    html += card("fill", "✍️", "语法填空专项", "随机 10 题语法填空（写出正确形式）");
    html += '</div>';
    html += '<div class="pixel-panel gk-feature" style="margin-top:14px" onclick="location.hash=\'#/gk/writing\'"><h3>📝 写作专项</h3><p>历年真题作文题目 + 参考范文，在线写并保存草稿</p></div>';
    h(html);
    window.scrollTo(0, 0);
  }
  function gkStartDrill(cat) {
    const allItems = [];
    papers().forEach(p => flatPaper(p).items.forEach(it => allItems.push(it)));
    let items = [], title = "";
    if (cat === "listen") {
      const pool = allItems.filter(x => x.sec === "listen");
      const audible = shuffleArr(pool.filter(x => x.t || x.audio));
      const rest = shuffleArr(pool.filter(x => !(x.t || x.audio)));
      items = audible.concat(rest).slice(0, 10);
      title = "听力专项 · 随机10题（优先有原声/原文）";
    } else if (cat === "lang") {
      items = shuffleArr(allItems.filter(x => x.sec === "lang" && x.kind === "choice")).slice(0, 10);
      title = "语言运用专项 · 随机10题";
    } else if (cat === "fill") {
      items = shuffleArr(allItems.filter(x => x.kind === "fill")).slice(0, 10);
      title = "语法填空专项 · 随机10题";
    } else if (cat === "reading") {
      const rd = allItems.filter(x => x.sec === "reading");
      if (rd.length) {
        const pick = rd[Math.floor(Math.random() * rd.length)];
        items = rd.filter(x => x.pid === pick.pid && x.grp === pick.grp).slice(0, 5);
      }
      title = "阅读理解专项 · 随机1篇";
    }
    if (!items.length) { toastOk("暂无可抽题目"); return; }
    startRun({ items: items, mode: "practice", pid: "drill", title: title, drill: cat });
  }
  function shuffleArr(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- 错题本 ---------- */
  function gkWrong() {
    const ws = st.wrongs || [];
    let html = '<div class="sec-title">📕 高考错题本（' + ws.length + '）</div>';
    if (!ws.length) { html += '<div class="pixel-panel"><p class="center">还没有错题～去套卷或专项里练练手吧！</p></div>'; h(html); return; }
    html += '<div class="pixel-panel gk-wrong-bar"><p class="gk-note">错题复习（艾宾浩斯循环）：重做答对会自动从错题本移除。</p><div class="gk-navrow"><button class="pixel-btn primary" onclick="gkRedoWrongs()">🔁 全部重做</button><button class="pixel-btn ghost small" onclick="gkClearWrongs()">清空</button></div></div>';
    html += '<div class="gk-review">';
    ws.forEach(w => {
      const idx = indexAll()[w.qid];
      if (!idx) return;
      html += '<div class="pixel-panel gk-revitem"><div class="gk-qmeta"><span class="badge gold">' + esc(idx.secName) + '</span><span class="badge">第 ' + idx.no + ' 题</span><span class="badge">' + esc(idx.paperTitle || "") + '</span></div>';
      html += '<div class="gk-rev-q">' + esc(idx.stem || ("（" + idx.no + "）")) + '</div>';
      if (idx.opts && idx.opts.length) html += '<div class="gk-rev-opts">' + idx.opts.map((o, i) => '<span class="' + (i === idx.ans ? "ans" : "") + '">' + "ABCD"[i] + ". " + esc(o) + '</span>').join("") + '</div>';
      html += '<div class="gk-rev-line">正确答案：<b class="ok">' + esc(correctText(idx)) + '</b></div>';
      if (idx.t) html += '<details class="gk-trans"><summary>查看听力原文</summary><div class="gk-trans-body">' + esc(idx.t) + '</div></details>';
      if (idx.passage) html += '<details class="gk-trans"><summary>查看阅读材料</summary><div class="gk-trans-body">' + esc(idx.passage) + '</div></details>';
      html += '</div>';
    });
    html += '</div>';
    h(html);
    window.scrollTo(0, 0);
  }
  function gkRedoWrongs() {
    const idx = indexAll();
    const items = (st.wrongs || []).map(w => idx[w.qid]).filter(Boolean);
    if (!items.length) { toastOk("暂无错题"); return; }
    startRun({ items: items, mode: "practice", pid: "drill", title: "错题重做 · " + items.length + "题", drill: "wrong" });
  }
  function gkClearWrongs() {
    if (!confirm("确定清空全部高考错题吗？")) return;
    st.wrongs = []; save(); gkWrong();
  }

  /* ---------- 写作 ---------- */
  function gkWriting() {
    const all = papers().filter(p => p.sections.find(s => s.key === "writing"));
    let html = '<div class="sec-title">✍️ 写作专项 · 历年作文与范文</div><p class="gk-tip">按高考要求：小作文（应用文，80～120字，10分）+ 大作文（命题作文，280～320字，30分）。写作后对照范文与写作要点自评。</p><div class="gk-paper-grid">';
    all.slice().sort((a, b) => b.year - a.year).forEach(p => {
      const w = p.sections.find(s => s.key === "writing");
      const done = st.writing[p.id] && st.writing[p.id].text ? "已保存草稿" : "未写";
      html += '<div class="pixel-panel gk-paper"><div class="gk-paper-top"><div class="gk-paper-year">' + (p.id === "sim2027" ? "模" : p.year) + '</div><div class="gk-paper-info"><h3>' + esc(p.title) + '</h3><div class="gk-tags"><span class="badge gold">写作 ' + w.score + ' 分</span><span class="badge">' + done + '</span>' + (w.sampleText ? '<span class="badge green">含范文</span>' : '') + '</div></div></div>';
      html += '<div class="gk-paper-actions"><button class="pixel-btn primary small" onclick="location.hash=\'#/gk/writing/' + p.id + '\'">✏️ 去写这篇</button></div></div>';
    });
    html += '</div>';
    h(html);
    window.scrollTo(0, 0);
  }
  function gkWritingDetail(id) {
    const p = paperById(id);
    if (!p) { gkWriting(); return; }
    const w = p.sections.find(s => s.key === "writing");
    if (!w) { gkWriting(); return; }
    const draft = st.writing[p.id] || {};
    let html = '<div class="gk-back"><a href="#/gk/writing">← 返回写作列表</a></div>';
    html += '<div class="sec-title">✍️ ' + esc(p.title) + ' · 写作</div>';
    html += '<div class="pixel-panel"><div class="gk-writing-prompt">' + esc(w.promptText || "") + '</div></div>';
    html += '<div class="pixel-panel mt"><div class="gk-write-head"><b>我的作文</b><span id="gk-charcount" class="gk-note">' + (draft.text ? String(draft.text.length) + " 字" : "0 字") + '</span></div>';
    html += '<textarea id="gk-write" class="gk-writearea" oninput="gkCountChars()" placeholder="在这里用日语写出你的作文（です・ます体）...">' + esc(draft.text || "") + '</textarea>';
    html += '<div class="gk-navrow"><button class="pixel-btn primary" onclick="gkSaveWriting(\'' + p.id + '\')">💾 保存草稿</button>';
    if (w.sampleText) html += '<button class="pixel-btn blue" onclick="gkToggleSample()">📖 查看参考范文</button>';
    html += '<button class="pixel-btn ghost" onclick="gkFinishWriting(\'' + p.id + '\')">✅ 完成打卡</button></div></div>';
    if (w.sampleText) html += '<div class="pixel-panel mt hidden" id="gk-sample"><div class="sec-title" style="margin-top:0">参考范文</div><div class="gk-sample-body">' + esc(w.sampleText) + '</div></div>';
    h(html);
    window.scrollTo(0, 0);
  }
  function gkCountChars() {
    const el = document.getElementById("gk-write"), c = document.getElementById("gk-charcount");
    if (el && c) c.textContent = el.value.length + " 字";
  }
  function gkSaveWriting(pid) {
    const el = document.getElementById("gk-write"); if (!el) return;
    st.writing[pid] = { text: el.value, savedAt: today() };
    save(); toastOk("✅ 草稿已保存（本机）");
  }
  function gkToggleSample() { const el = document.getElementById("gk-sample"); if (el) el.classList.toggle("hidden"); }
  function gkFinishWriting(pid) {
    const el = document.getElementById("gk-write");
    if (el) {
      if (el.value.trim().length < 20) { toastOk("先写一点内容再打卡吧～"); return; }
      st.writing[pid] = { text: el.value, savedAt: today(), done: true };
      st.writingCount = (st.writingCount || 0) + 1;
      save(); toastOk("✅ 已完成写作打卡！");
    }
  }

  /* ---------- 进度 ---------- */
  function gkProgress() {
    const all = papers();
    const hist = st.history || [];
    const recs = Object.entries(st.results || {});
    let html = '<div class="sec-title">📊 高考学习进度</div>';
    html += '<div class="gk-grid gk-grid-3">';
    html += '<div class="pixel-panel gk-statbox"><b>' + recs.length + '</b><span>已模考套卷</span></div>';
    html += '<div class="pixel-panel gk-statbox"><b>' + hist.length + '</b><span>累计模考次数</span></div>';
    html += '<div class="pixel-panel gk-statbox"><b>' + (st.wrongs || []).length + '</b><span>错题待复习</span></div>';
    html += '</div>';
    const ssP = st.secStats || {};
    const SN2 = { listen: "听力", reading: "阅读", lang: "语言运用" };
    const sk2 = Object.keys(ssP).filter(k => SN2[k] && ssP[k].n > 0);
    if (sk2.length) {
      html += '<div class="pixel-panel"><div class="sec-title" style="margin-top:0">各板块累计正确率</div>';
      sk2.forEach(k => {
        const v = ssP[k]; const pct = Math.round(v.ok / Math.max(1, v.n) * 100);
        html += '<div class="gk-prog-row"><div class="gk-prog-name">' + SN2[k] + '</div><div class="gk-prog-bar"><i style="width:' + pct + '%"></i></div><div class="gk-prog-val">' + pct + '%（' + v.ok + '/' + v.n + '）</div></div>';
      });
      html += '</div>';
    }
    // per paper best
    html += '<div class="pixel-panel mt"><div class="sec-title" style="margin-top:0">套卷完成情况</div><div class="gk-prog-list">';
    all.slice().sort((a, b) => b.year - a.year).forEach(p => {
      const f = flatPaper(p);
      const rec = st.results[p.id];
      const pct = rec ? Math.min(100, Math.round(rec.best / Math.max(1, rec.bestFull || f.objFull) * 100)) : 0;
      html += '<div class="gk-prog-row"><div class="gk-prog-name">' + esc(p.title) + '</div><div class="gk-prog-bar"><i style="width:' + pct + '%"></i></div><div class="gk-prog-val">' + (rec ? rec.best + "/" + (rec.bestFull || f.objFull) : "未做") + '</div></div>';
    });
    html += '</div></div>';
    if (hist.length) {
      html += '<div class="pixel-panel mt"><div class="sec-title" style="margin-top:0">最近成绩</div><div class="gk-chart">';
      hist.slice(0, 12).reverse().forEach(x => {
        const pct = Math.max(4, Math.min(100, Math.round(x.score / Math.max(1, x.full) * 100)));
        html += '<div class="gk-bar" title="' + esc(x.title) + ' ' + x.score + '/' + x.full + '"><i style="height:' + pct + '%"></i><span>' + x.score + '</span></div>';
      });
      html += '</div></div>';
    }
    // drill stats
    const dr = st.drills || {};
    const keys = Object.keys(dr);
    if (keys.length) {
      html += '<div class="pixel-panel mt"><div class="sec-title" style="margin-top:0">专项训练统计</div><div class="gk-secgrid">';
      keys.forEach(k => { const d = dr[k]; html += '<div class="gk-secbox"><b>' + { listen: "听力", lang: "语言运用", reading: "阅读", fill: "语法填空", wrong: "错题重做" }[k] || k + '</b><span>' + d.ok + ' / ' + d.n + '</span><small>正确率 ' + Math.round(d.ok / Math.max(1, d.n) * 100) + '%</small></div>'; });
      html += '</div></div>';
    }
    if (st.writingCount) html += '<div class="pixel-panel mt"><p>✍️ 已完成写作打卡 <b>' + st.writingCount + '</b> 次</p></div>';
    h(html);
    window.scrollTo(0, 0);
  }


  /* ================= 阶段课程（入门→基础→提升→真题冲刺） ================= */
  const CRS = () => window.GK_COURSE || { stages: [], kanaBasic: [], kanaDaku: [], kanaRows: [], words: {}, grammar: [], stageQuiz: {} };
  const STAGE_NAME = { s0: "入门起航", s1: "基础夯实", s2: "能力提升", s3: "真题冲刺" };

  function courseRec(key) {
    const c = (st.course && st.course[key]) || null;
    return c ? c : { best: 0, attempts: 0, passed: false };
  }
  function stageOf(sid) {
    const arr = CRS().stages || [];
    return arr.find(x => x.id === sid) || arr[0] || { id: "s0", name: "入门起航", ico: "🌱", tag: "零基础", level: "N5前", desc: "" };
  }
  function stageProgress(sid) {
    if (sid === "s3") {
      const reals = window.GK_PAPERS || [];
      const done = reals.filter(p => st.results && st.results[p.id]).length;
      return Math.round(done / Math.max(1, reals.length) * 100);
    }
    const keys = sid === "s0" ? ["kana", "words_s0", "gram_s0", "quiz_s0"] : ["words_" + sid, "gram_" + sid, "quiz_" + sid];
    let sum = 0;
    keys.forEach(k => { const c = (st.course && st.course[k]) || null; sum += c ? (c.best || (c.passed ? 60 : 0)) : 0; });
    return Math.round(sum / keys.length);
  }
  function gkSay(text) {
    if (!text) return;
    try { if (typeof speak === "function") speak(text, 0.88, "ja-JP"); } catch (e) {}
  }
  function gkSayEl(el) { if (el && el.getAttribute) gkSay(el.getAttribute("data-say") || ""); }

  function makeKanaQuiz(n) {
    const C = CRS();
    const all = (C.kanaBasic || []).map(x => Object.assign({ grp: "basic" }, x)).concat((C.kanaDaku || []).map(x => Object.assign({ grp: "daku" }, x)));
    const pool = shuffleArr(all);
    const out = [];
    const types = ["h2r", "k2h", "r2h"];
    for (let i = 0; i < Math.min(n, pool.length); i++) {
      const item = pool[i];
      const typ = types[i % types.length];
      const others = shuffleArr(all.filter(x => x.r !== item.r && x.h !== item.h)).slice(0, 3);
      let stem, correct, cands;
      if (typ === "h2r") { stem = "平假名「" + item.h + "」的读音是？"; correct = item.r; cands = [item.r].concat(others.map(x => x.r)); }
      else if (typ === "k2h") { stem = "片假名「" + item.k + "」对应的平假名是？"; correct = item.h; cands = [item.h].concat(others.map(x => x.h)); }
      else { stem = "读音「" + item.r + "」对应的平假名是？"; correct = item.h; cands = [item.h].concat(others.map(x => x.h)); }
      let opts = shuffleArr([...new Set(cands)]).slice(0, 4);
      if (opts.indexOf(correct) < 0) opts[0] = correct;
      out.push({ qid: "course::kana::" + item.h + "::" + typ + "::" + i, pid: "course", sec: "kana", secName: "五十音", no: i + 1, kind: "choice", stem: stem, opts: opts, ans: opts.indexOf(correct), passage: "", t: "", audio: "", each: 1, stage: "s0", label: i + 1 });
    }
    return out;
  }
  function makeWordQuiz(sid, n) {
    const C = CRS();
    const arr = (C.words && C.words[sid]) || [];
    if (!arr.length) return [];
    const list = shuffleArr(arr);
    const out = [];
    for (let i = 0; i < Math.min(n, list.length); i++) {
      const w = list[i];
      const others = shuffleArr(arr.filter(x => x.m !== w.m && x.w !== w.w)).slice(0, 3);
      let stem, correct, raw;
      if (i % 3 === 0 && w.w !== w.k) { stem = "「" + w.k + "」的汉字/写法是？"; correct = w.w; raw = [w.w].concat(others.map(x => x.w)); }
      else { stem = "「" + w.k + "」" + (w.w !== w.k ? "（" + w.w + "）" : "") + " 的意思是？"; correct = w.m; raw = [w.m].concat(others.map(x => x.m)); }
      let opts = shuffleArr([...new Set(raw)]).slice(0, 4);
      if (opts.indexOf(correct) < 0) opts[0] = correct;
      out.push({ qid: "course::words::" + sid + "::" + w.w + "::" + i, pid: "course", sec: "words", secName: "词汇 · " + sid.toUpperCase(), no: i + 1, kind: "choice", stem: stem, opts: opts, ans: opts.indexOf(correct), passage: "", t: "", audio: "", each: 1, stage: sid, label: i + 1 });
    }
    return out;
  }
  function makeGramQuiz(sid, n) {
    const C = CRS();
    const gs = shuffleArr((C.grammar || []).filter(g => g.stage === sid));
    const out = [];
    gs.slice(0, n || gs.length).forEach((g, i) => {
      if (!g.quiz) return;
      out.push({ qid: "course::gram::" + g.id, pid: "course", sec: "grammar", secName: "语法 · " + sid.toUpperCase(), no: i + 1, kind: "choice", stem: g.quiz.stem, opts: g.quiz.opts, ans: g.quiz.ans, passage: "", t: "", audio: "", each: 1, stage: sid, label: i + 1, note: "考点：" + g.title });
    });
    return out;
  }
  function makeStageQuiz(sid) {
    const C = CRS();
    const sq = (C.stageQuiz && C.stageQuiz[sid]) || {};
    const items = [];
    let no = 1;
    (sq.listen || []).forEach(x => {
      items.push({ qid: "course::sq::" + sid + "::L" + no, pid: "course", sec: "listen", secName: "阶段测评 · 听力", no: no, kind: "choice", stem: x.stem, opts: x.opts, ans: x.ans, passage: "", t: x.t || "", audio: "", each: 1, stage: sid });
      no++;
    });
    (sq.read || []).forEach(x => {
      items.push({ qid: "course::sq::" + sid + "::R" + no, pid: "course", sec: "reading", secName: "阶段测评 · 阅读", no: no, kind: "choice", stem: x.stem, opts: x.opts, ans: x.ans, passage: x.passage || "", t: "", audio: "", each: 1, stage: sid });
      no++;
    });
    makeWordQuiz(sid, 4).forEach(it => { it.no = no; it.label = no; no++; items.push(it); });
    makeGramQuiz(sid, 4).forEach(it => { it.no = no; it.label = no; no++; items.push(it); });
    return items;
  }
  function gkStartKanaQuiz() { startRun({ items: makeKanaQuiz(12), mode: "practice", pid: "course", title: "五十音测验 · 12题", drill: "kana", courseKey: "kana" }); }
  function gkStartWordQuiz(sid) { startRun({ items: makeWordQuiz(sid, 12), mode: "practice", pid: "course", title: (STAGE_NAME[sid] || sid) + " · 词汇测验", drill: "words_" + sid, courseKey: "words_" + sid }); }
  function gkStartGramQuiz(sid) { startRun({ items: makeGramQuiz(sid, 8), mode: "practice", pid: "course", title: (STAGE_NAME[sid] || sid) + " · 语法测验", drill: "gram_" + sid, courseKey: "gram_" + sid }); }
  function gkStartStageQuiz(sid) { startRun({ items: makeStageQuiz(sid), mode: "practice", pid: "course", title: (STAGE_NAME[sid] || sid) + " · 阶段测评", drill: "quiz_" + sid, courseKey: "quiz_" + sid }); }
  function gkStartPlacement() {
    const pool = [];
    ["s0", "s1", "s2"].forEach(sid => { shuffleArr(makeStageQuiz(sid)).slice(0, 4).forEach(it => pool.push(it)); });
    startRun({ items: shuffleArr(pool), mode: "practice", pid: "placement", title: "入学分级测试 · 12题", placement: true });
  }

  function stageCardsHtml() {
    const C = CRS();
    return '<div class="gk-stage-grid">' + (C.stages || []).map(s => {
      const pct = stageProgress(s.id);
      return '<div class="pixel-panel gk-stage-card s-' + s.id + '" onclick="location.hash=\'#/gk/stage/' + s.id + '\'">' +
        '<div class="gk-stage-head"><span class="gk-stage-ico">' + s.ico + '</span><div><div class="gk-stage-name">' + esc(s.name) + '</div><div class="gk-stage-meta"><span class="badge gold">' + esc(s.tag) + '</span><span class="badge">' + esc(s.level) + '</span></div></div><span class="gk-stage-arrow">›</span></div>' +
        '<p class="gk-stage-desc">' + esc(s.desc) + '</p>' +
        '<div class="gk-prog-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="gk-stage-foot">进度 ' + pct + '% · ' + (s.id === "s3" ? "历年真题套卷" : "阶段课程") + '</div></div>';
    }).join("") + '</div>';
  }
  function placementMini() {
    return '<div class="pixel-panel gk-placement-mini"><button class="pixel-btn primary small" onclick="gkStartPlacement()">🎓 入学分级测试（12题）</button><span class="gk-note"> 不确定从哪开始？系统按正确率推荐阶段起点' + (st.placement ? '；上次推荐：<b style="color:var(--gold)">' + (STAGE_NAME[st.placement.stage] || st.placement.stage) + '</b>（' + st.placement.score + '/' + st.placement.total + '）' : '') + '</span></div>';
  }
  function modCard(title, ico, desc, pct, btns) {
    return '<div class="pixel-panel gk-module-card"><div class="gk-mod-left"><h3>' + ico + ' ' + esc(title) + '</h3><p class="gk-note">' + desc + '</p><div class="gk-prog-bar"><i style="width:' + pct + '%"></i></div><div class="gk-stage-foot">最好成绩 ' + pct + '%</div></div><div class="gk-mod-btns">' + btns + '</div></div>';
  }
  function gkCourse() {
    let html = '<div class="gk-back"><a href="#/gk">← 高考首页</a></div>';
    html += '<div class="sec-title">🧭 学习路径 · 从入门到高考冲刺</div>';
    html += '<p class="gk-tip">高考真题是整个 App 的练习基础；零基础或基础薄弱的同学，按四个阶段循序学习即可。阶段之间不锁定，可以随时进入任意阶段或模块。</p>';
    html += placementMini();
    html += stageCardsHtml();
    html += '<div class="pixel-panel gk-note-box"><p class="gk-note">💡 高考试题库（2015–2026 历年真题 + 原创模拟）已作为「真题冲刺」阶段和所有专项练习的内容来源：可以做套卷模考，也可以在专项训练里按题型练。</p></div>';
    h(html);
    window.scrollTo(0, 0);
  }
  function gkStage(sid) {
    const s = stageOf(sid);
    if (!s) { gkCourse(); return; }
    const pct = stageProgress(s.id);
    let html = '<div class="gk-back"><a href="#/gk/course">← 学习路径</a></div>';
    html += '<div class="pixel-panel gk-stage-hero s-' + s.id + '"><div class="gk-stage-head"><span class="gk-stage-ico big">' + s.ico + '</span><div><div class="gk-stage-name">' + esc(s.name) + '</div><div class="gk-stage-meta"><span class="badge gold">' + esc(s.tag) + '</span><span class="badge">' + esc(s.level) + '</span></div></div></div><p class="gk-stage-desc">' + esc(s.desc) + '</p><div class="gk-prog-bar"><i style="width:' + pct + '%"></i></div><div class="gk-stage-foot">阶段进度 ' + pct + '%</div></div>';
    if (s.id === "s0") {
      html += modCard('五十音图', 'あ', '平假名 / 片假名 / 浊音对照表，点击可听发音；含 12 题假名测验。', courseRec('kana').best || 0, '<button class="pixel-btn blue small" onclick="location.hash=\'#/gk/kana\'">查看五十音</button><button class="pixel-btn primary small" onclick="gkStartKanaQuiz()">开始测验</button>');
      html += modCard('入门词汇 · ' + ((CRS().words.s0 || []).length) + ' 词', '📖', '问候、数字、时间、家庭、学校、常用动词与形容词。', courseRec('words_s0').best || 0, '<button class="pixel-btn blue small" onclick="location.hash=\'#/gk/words/s0\'">查看词表</button><button class="pixel-btn primary small" onclick="gkStartWordQuiz(\'s0\')">开始测验</button>');
      html += modCard('入门语法 · 8 讲', '📐', '判断句、否定、疑问、指示词、存在句、ます形、形容词谓语。', courseRec('gram_s0').best || 0, '<button class="pixel-btn blue small" onclick="location.hash=\'#/gk/grammar/s0\'">查看讲解</button><button class="pixel-btn primary small" onclick="gkStartGramQuiz(\'s0\')">开始测验</button>');
      html += modCard('阶段测评 · 入门起航', '🏁', '12 题综合测评（听力、阅读、词汇、语法），达到 60% 即通过本阶段。', courseRec('quiz_s0').best || 0, '<button class="pixel-btn primary small" onclick="gkStartStageQuiz(\'s0\')">开始测评</button>');
    } else if (s.id === "s1" || s.id === "s2") {
      const wcount = (CRS().words[s.id] || []).length;
      const gcount = (CRS().grammar || []).filter(g => g.stage === s.id).length;
      const label = s.id === "s1" ? "基础" : "提升";
      html += modCard(label + '词汇 · ' + wcount + ' 词', '📖', s.id === "s1" ? '日常生活、学校与基础动作表达。' : '高考高频抽象词：影响、环境、经验、文化、社会等。', courseRec('words_' + s.id).best || 0, '<button class="pixel-btn blue small" onclick="location.hash=\'#/gk/words/' + s.id + '\'">查看词表</button><button class="pixel-btn primary small" onclick="gkStartWordQuiz(\'' + s.id + '\')">开始测验</button>');
      html += modCard(label + '语法 · ' + gcount + ' 讲', '📐', s.id === "s1" ? 'て形、ない形、た形、たい、比较、原因、ながら、そうです。' : 'ば、たら、ても、ように、らしい、使役、受身、推测表达。', courseRec('gram_' + s.id).best || 0, '<button class="pixel-btn blue small" onclick="location.hash=\'#/gk/grammar/' + s.id + '\'">查看讲解</button><button class="pixel-btn primary small" onclick="gkStartGramQuiz(\'' + s.id + '\')">开始测验</button>');
      html += modCard('阶段测评 · ' + s.name, '🏁', '12 题综合测评（听力、阅读、词汇、语法），达到 60% 即通过本阶段。', courseRec('quiz_' + s.id).best || 0, '<button class="pixel-btn primary small" onclick="gkStartStageQuiz(\'' + s.id + '\')">开始测评</button>');
    } else {
      const reals = window.GK_PAPERS || [];
      const done = reals.filter(p => st.results && st.results[p.id]).length;
      html += modCard('历年真题套卷', '🏆', '2015–2026 共 ' + reals.length + ' 套真题 + 原创模拟，已完成 ' + done + ' 套。整卷 120 分钟模考或分节练习。', Math.round(done / Math.max(1, reals.length) * 100), '<button class="pixel-btn primary small" onclick="location.hash=\'#/gk/papers\'">去刷真题</button>');
      html += modCard('专项训练', '🎯', '听力（优先有原声/原文的题）、语言运用、阅读、语法填空，按题型突破。', (st.drills && st.drills.listen) ? Math.round(st.drills.listen.ok / Math.max(1, st.drills.listen.n) * 100) : 0, '<button class="pixel-btn blue small" onclick="location.hash=\'#/gk/drill\'">去练专项</button>');
      html += modCard('写作专项', '✍️', '历年真题作文题 + 参考范文，在线写并保存草稿，已完成打卡 ' + (st.writingCount || 0) + ' 次。', st.writingCount ? 100 : 0, '<button class="pixel-btn blue small" onclick="location.hash=\'#/gk/writing\'">去写作文</button>');
      html += modCard('错题本', '📕', '错题回顾与重做，答对自动移除。当前错题 ' + ((st.wrongs || []).length) + ' 道。', (st.wrongs && !st.wrongs.length && st.history && st.history.length) ? 100 : 0, '<button class="pixel-btn ghost small" onclick="location.hash=\'#/gk/wrong\'">查看错题本</button>');
    }
    html += '<div class="gk-navrow"><button class="pixel-btn ghost small" onclick="location.hash=\'#/gk/course\'">← 全部阶段</button><button class="pixel-btn ghost small" onclick="location.hash=\'#/gk\'">回高考首页</button></div>';
    h(html);
    window.scrollTo(0, 0);
  }
  function gkKana() {
    const C = CRS();
    const rows = C.kanaRows || [];
    const daku = C.kanaDaku || [];
    let html = '<div class="gk-back"><a href="#/gk/stage/s0">← 入门起航</a></div>';
    html += '<div class="sec-title">あ 五十音图</div>';
    html += '<div class="pixel-panel gk-module-head"><span class="gk-note">点击假名可听发音 · 46 个基本假名 + 25 个浊音/半浊音 · 最好成绩 ' + (courseRec('kana').best || 0) + '%</span><button class="pixel-btn primary small" onclick="gkStartKanaQuiz()">开始五十音测验</button></div>';
    html += '<div class="pixel-panel gk-kana-panel"><div class="gk-kana-grid">';
    rows.forEach(row => row.forEach(cell => {
      if (!cell) { html += '<div class="gk-kana-cell empty"></div>'; return; }
      html += '<button class="gk-kana-cell" data-say="' + esc(cell.h) + '" onclick="gkSayEl(this)"><span class="kh">' + cell.h + '</span><span class="kk">' + cell.k + '</span><span class="kr">' + cell.r + '</span></button>';
    }));
    html += '</div></div>';
    html += '<div class="pixel-panel gk-kana-panel mt"><div class="sec-title" style="margin-top:0">浊音 · 半浊音</div><div class="gk-kana-grid daku">' + daku.map(k => '<button class="gk-kana-cell" data-say="' + esc(k.h) + '" onclick="gkSayEl(this)"><span class="kh">' + k.h + '</span><span class="kk">' + k.k + '</span><span class="kr">' + k.r + '</span></button>').join('') + '</div></div>';
    html += '<div class="gk-navrow"><button class="pixel-btn primary" onclick="gkStartKanaQuiz()">▶ 开始五十音测验（12题）</button></div>';
    h(html);
    window.scrollTo(0, 0);
  }
  function gkWords(sid) {
    const C = CRS();
    const arr = (C.words && C.words[sid]) || [];
    const rec = courseRec("words_" + sid);
    let html = '<div class="gk-back"><a href="#/gk/stage/' + sid + '">← 返回阶段</a></div>';
    html += '<div class="sec-title">📖 ' + (STAGE_NAME[sid] || sid) + ' · 词汇表（' + arr.length + ' 词）</div>';
    html += '<div class="pixel-panel gk-module-head"><span class="gk-note">最好成绩 ' + (rec.best || 0) + '% · 点击 🔊 可听读音</span><button class="pixel-btn primary small" onclick="gkStartWordQuiz(\'' + sid + '\')">开始词汇测验</button></div>';
    html += '<div class="gk-word-grid">' + arr.map(w => '<div class="pixel-panel gk-word-card"><div class="gk-word-top"><div><b class="gk-word-kana">' + esc(w.k) + '</b><span class="gk-word-kanji">' + (w.w !== w.k ? esc(w.w) : "") + '</span></div><button class="gk-say-btn" data-say="' + esc(w.k) + '" onclick="gkSayEl(this)">🔊</button></div><div class="gk-word-m">' + esc(w.m) + '</div></div>').join('') + '</div>';
    h(html);
    window.scrollTo(0, 0);
  }
  function gkGrammar(sid) {
    const C = CRS();
    const gs = (C.grammar || []).filter(g => g.stage === sid);
    const rec = courseRec("gram_" + sid);
    let html = '<div class="gk-back"><a href="#/gk/stage/' + sid + '">← 返回阶段</a></div>';
    html += '<div class="sec-title">📐 ' + (STAGE_NAME[sid] || sid) + ' · 语法讲解（' + gs.length + ' 讲）</div>';
    html += '<div class="pixel-panel gk-module-head"><span class="gk-note">最好成绩 ' + (rec.best || 0) + '% · 点击 🔊 听例句</span><button class="pixel-btn primary small" onclick="gkStartGramQuiz(\'' + sid + '\')">开始语法测验</button></div>';
    gs.forEach((g, i) => {
      html += '<div class="pixel-panel gk-gram-card"><div class="gk-gram-head"><span class="gk-gram-no">' + (i + 1) + '</span><h3>' + esc(g.title) + '</h3></div>';
      html += '<div class="gk-gram-point">' + esc(g.point) + '</div><p class="gk-gram-expl">' + esc(g.expl) + '</p>';
      html += '<div class="gk-gram-ex">' + (g.ex || []).map(e => '<div class="gk-gram-exrow"><button class="gk-say-btn" data-say="' + esc(e.jp) + '" onclick="gkSayEl(this)">🔊</button><div><div class="gk-ex-jp">' + esc(e.jp) + '</div><div class="gk-ex-zh">' + esc(e.zh) + '</div></div></div>').join('') + '</div>';
      html += '</div>';
    });
    h(html);
    window.scrollTo(0, 0);
  }

  /* ---------- 路由 ---------- */
  function route(hash) {
    if (!hash.startsWith("#/gk")) return false;
    stopTimer();
    try { if (typeof stopSpeak === "function") stopSpeak(); } catch (e) {}
    run = null;
    const parts = hash.replace(/^#\/gk\/?/, "").split("/").filter(Boolean);
    const p0 = parts[0] || "";
    setNav("gk");
    if (!p0) { gkHome(); return true; }
    if (p0 === "course") { gkCourse(); return true; }
    if (p0 === "stage") { gkStage(parts[1] || "s0"); return true; }
    if (p0 === "kana") { gkKana(); return true; }
    if (p0 === "words") { gkWords(parts[1] || "s0"); return true; }
    if (p0 === "grammar") { gkGrammar(parts[1] || "s0"); return true; }
    if (p0 === "placement") { gkStartPlacement(); return true; }
    if (p0 === "papers") { gkPapers(); return true; }
    if (p0 === "paper") { gkPaperDetail(parts[1]); return true; }
    if (p0 === "drill") { gkDrillHub(); return true; }
    if (p0 === "wrong") { gkWrong(); return true; }
    if (p0 === "progress") { gkProgress(); return true; }
    if (p0 === "writing") { if (parts[1]) gkWritingDetail(parts[1]); else gkWriting(); return true; }
    gkHome(); return true;
  }
  function setNav(mode) {
    const n1 = document.getElementById("nav-gk"), n2 = document.getElementById("nav-jlpt");
    if (n1 && n2) { n1.classList.toggle("hidden", mode !== "gk"); n2.classList.toggle("hidden", mode === "gk"); }
  }

  window.Gk = { route: route, state: st, papers: papers, _run: function(){ return run; }, _flat: flatPaper };
  /* 全局回调（供 onclick 调用） */
  window.gkJump = gkJump; window.gkPrev = gkPrev; window.gkNext = gkNext;
  window.gkPick = gkPick; window.gkFillSubmit = gkFillSubmit; window.gkPlay = gkPlay;
  window.gkSubmit = gkSubmit; window.gkStartExam = gkStartExam; window.gkStartSection = gkStartSection;
  window.gkResumeExam = gkResumeExam; window.gkDiscardExam = gkDiscardExam;
  window.gkSayEl = gkSayEl; window.gkStartKanaQuiz = gkStartKanaQuiz; window.gkStartWordQuiz = gkStartWordQuiz;
  window.gkStartGramQuiz = gkStartGramQuiz; window.gkStartStageQuiz = gkStartStageQuiz; window.gkStartPlacement = gkStartPlacement;
  window.gkStartDrill = gkStartDrill; window.gkRedoWrongs = gkRedoWrongs; window.gkClearWrongs = gkClearWrongs;
  window.gkCountChars = gkCountChars; window.gkSaveWriting = gkSaveWriting; window.gkToggleSample = gkToggleSample; window.gkFinishWriting = gkFinishWriting;
})();
