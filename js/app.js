/* 画面：役職の階段・技術のチェック表・スタッフ本人の画面・設定
 * 使い方は2つ。どちらも同じアプリで、最初に選ぶ。
 *  - ケンさん：全員の記録を付ける。この端末の localStorage に、パスワードで暗号化して保存する（正本）
 *  - スタッフ：自分のスマホで、自分の進み具合だけを見る。ケンさんから「本人コード」をもらって入れる（名前は入らない）
 * どちらも外へは送らない（index.html の CSP でも止めている）。 */
(function (root) {
  'use strict';
  const { ladder: L, model: M, i18n: I, vault: V, xlsx: X, lockbox: B } = root.HR;
  const doc = root.document;
  const $ = sel => doc.querySelector(sel);
  // ほかのサイトの枠（iframe）の中では動かない。上に透明な画面を重ねて押させる「はめ込み」を防ぐ
  if (root.top !== root.self) { doc.body.textContent = 'Open this app directly / Mở trực tiếp ứng dụng này / 直接開いてください'; return; }
  const AUTO_LOCK_MIN = 10;
  const ls = {
    get: k => { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { root.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: k => { try { root.localStorage.removeItem(k); } catch (e) {} }
  };

  let lang = I.LANGS.includes(ls.get(M.LANG_KEY)) ? ls.get(M.LANG_KEY) : 'vi';
  const t = (k, v) => I.t(lang, k, v);
  const tx = a => a[Math.max(0, I.LANGS.indexOf(lang))] || a[0];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // かっこのかたまり（〜）を途中で折り返さない
  const txh = a => esc(tx(a)).replace(/（[^（）]{1,24}）/g, m => '<span class="nw">' + m + '</span>');

  // ---------- 状態 ----------
  let st = null;                       // ケンさんの記録。開いているときだけメモリに持つ
  // box：保存してある鍵箱（js/lockbox.js）。ring と m：開いている間だけ持つ中の鍵
  const sec = { ring: null, m: null, box: null, last: Date.now(), saving: Promise.resolve() };
  // code：いま見せている回復コード（保存しない）。reset：回復コードで開いた後、新しいパスワードを決めるまで
  // period：評価シートで開いている期（'2026-2' など）
  const ui = { tab: 'ladder', sel: null, form: null, focus: null, msg: '', code: null, reset: null, period: null };
  try { const raw = ls.get(M.KEY); if (raw) { const env = JSON.parse(raw); if (B.isBox(env) || B.isLegacy(env)) sec.box = env; } } catch (e) {}
  let mode = sec.box ? 'ken' : (['ken', 'staff'].includes(ls.get(M.MODE_KEY)) ? ls.get(M.MODE_KEY) : null);
  let card = null;                     // スタッフのスマホ：自分の本人コード
  let cardErr = '';                    // 入っていたコードが読めないとき（項目の版が変わったなど）
  try { const c = ls.get(M.CARD_KEY); if (c) card = M.decodeCard(c); } catch (e) { card = null; cardErr = e.message || 'card-check'; }
  function setMode(m) { mode = m; if (m) ls.set(M.MODE_KEY, m); else ls.del(M.MODE_KEY); }
  // デモ：架空のスタッフで、ケンさんの画面を全部見る。パスワードなし・何も保存しない
  // （鍵が無いので save は何もしない。使い方の選択も保存しない）
  let demoFrom = null;
  function startDemo() {
    if (mode !== 'demo') demoFrom = mode;
    sec.ring = null; sec.m = null; Object.assign(ui, { code: null, reset: null, form: null, focus: null, sel: null });
    st = M.demoState(); mode = 'demo';
  }
  function endDemo() { st = null; ui.form = null; ui.focus = null; mode = demoFrom; demoFrom = null; }

  // touch=true：記録が変わった（バックアップの催促に使う）
  function save(touch) {
    if (!sec.ring || !st) return;
    if (touch !== false) st.changedAt = M.today();
    const snap = M.clone(st), sess = { m: sec.m, ring: sec.ring };
    return keep(box => B.reseal(box, sess, snap));
  }
  // 鍵箱を変える操作は、1つずつ順番に（保存とパスワードの入れ替えがぶつからないように）
  function keep(fn) {
    sec.saving = sec.saving.then(async () => {
      const box = await fn(sec.box); sec.box = box;
      if (!ls.set(M.KEY, JSON.stringify(box))) flash(t('msg.saveFail'), true);
    }).catch(() => flash(t('msg.saveFail'), true));
    return sec.saving;
  }
  function startSession(r) { st = M.normalize(r.obj); sec.ring = r.sess.ring; sec.m = r.sess.m; sec.last = Date.now(); }
  // 回復コードを作って、1回だけ見せる
  async function showNewCode(slot) {
    const sess = { m: sec.m, ring: sec.ring }; let code = null;
    await keep(async box => { const r = await B.setCode(box, sess, slot, M.today()); code = r.code; return r.box; });
    if (code) { ui.code = { slot, code }; render(); root.scrollTo(0, 0); }
  }
  function lock() { st = null; sec.ring = null; sec.m = null; ui.form = null; ui.focus = null; ui.code = null; ui.reset = null; render(); }
  function flash(m, bad) { ui.msg = (bad ? '!' : '') + m; renderMsg(); clearTimeout(flash.tm); flash.tm = setTimeout(() => { ui.msg = ''; renderMsg(); }, 5000); }
  function renderMsg() { const el = $('#msg'); if (!el) return; el.textContent = ui.msg.replace(/^!/, ''); el.className = 'msg' + (ui.msg ? ' show' : '') + (ui.msg.startsWith('!') ? ' ng' : ''); el.setAttribute('role', ui.msg.startsWith('!') ? 'alert' : 'status'); }

  // ---------- 確認・パスワードの小窓 ----------
  function ask(text) {
    return new Promise(res => {
      const d = $('#ask'); $('#askText').textContent = text; $('#askOk').textContent = t('btn.ok'); $('#askCancel').textContent = t('btn.cancel');
      d.onclose = () => res(d.returnValue === 'ok'); d.returnValue = ''; d.showModal();
    });
  }
  function askPassword(text) {
    return new Promise(res => {
      const d = $('#askPw'), inp = $('#askPwInput'); $('#askPwText').textContent = text; inp.value = '';
      $('#askPwOk').textContent = t('btn.ok'); $('#askPwCancel').textContent = t('btn.cancel');
      d.onclose = () => res(d.returnValue === 'ok' ? inp.value : null); d.returnValue = ''; d.showModal(); inp.focus();
    });
  }

  // ---------- 部品 ----------
  const lvName = n => tx(L.level(n).name);
  const badge = n => `<span class="lv lv${n}">${n}</span>`;
  const selected = () => st && (st.staff.find(s => s.id === ui.sel) || st.staff[0]) || null;
  const sinceText = s => t('check.since', { d: esc(s.since), n: M.monthsBetween(s.since, M.today()) });

  // 技術の基準（「できる」と判断する目安・安全のために必ずすること）。押すと開く
  function critHtml(id) {
    const cs = L.CRITERIA[id]; if (!cs) return '';
    return `<details class="crit"><summary>${t('crit.open')}</summary>${cs.map(c => `<p><b>${t('crit.std')}</b><br>${esc(tx(c.std))}</p><p class="safe"><b>${t('crit.safe')}</b><br>${esc(tx(c.safe))}</p>`).join('')}</details>`;
  }
  const respHtml = lv => `<h3>${t('ladder.resp')}</h3><ul class="duties">${lv.resp.map(d => `<li>${txh(d)}</li>`).join('')}</ul>`;
  const basicsHtml = () => `<section class="card"><h3>${t('ladder.basics')}</h3><p class="small muted">${t('ladder.basicsLead')}</p><dl class="rules">${L.BASICS.map(b => `<dt>${esc(tx(b[0]))}</dt><dd>${esc(tx(b[1]))}</dd>`).join('')}</dl></section>`;
  const payText = s => s.payStep === null ? '' : ` ・ ${t('rv.payStepV', { n: s.payStep })}`;

  function staffChips() {
    if (!st.staff.length) return `<p class="muted">${t('staff.none')}</p>`;
    const cur = selected();
    return `<div class="chips">${st.staff.map(s => `<button class="chip${cur && cur.id === s.id ? ' on' : ''}" data-act="sel" data-id="${s.id}" aria-pressed="${cur && cur.id === s.id}">${badge(s.level)} ${esc(s.name)}</button>`).join('')}</div>`;
  }

  // ---------- 画面1：役職の階段（だれでも見られる。個人のデータは無い） ----------
  function viewLadder() {
    let h = `<section class="card intro"><h2>${t('ladder.title')}</h2><p>${t('ladder.lead')}</p>${mode === 'ken' || mode === 'demo' ? '' : `<button class="linkbtn" data-act="demo">${t('demo.start')}</button>`}</section>`;
    for (let n = L.TOP; n >= 1; n--) {
      const lv = L.level(n), step = L.stepFrom(n - 1);
      h += `<section class="card level" id="lv${n}">
        <div class="lvhead">${badge(n)}<div><b class="lvname">${esc(tx(lv.name))}</b><div class="muted small">${esc(lv.name.filter((_, i) => i !== I.LANGS.indexOf(lang)).join(' ・ '))}</div></div></div>
        <p class="guide">${esc(tx(lv.guide))}${lv.note ? `<br><span class="muted small">${esc(tx(lv.note))}</span>` : ''}</p>
        ${lv.commission ? `<p class="comm">${esc(tx(L.COMMISSION))}</p>` : ''}
        <h3>${t('ladder.duties')}</h3><ul class="duties">${lv.duties.map(d => `<li>${txh(d)}</li>`).join('')}</ul>
        ${lv.crit ? `<h3>${t('crit.head')}</h3><ul class="duties">${lv.crit.map(c => `<li>${txh(c[1])}${critHtml(c[0])}</li>`).join('')}</ul>` : ''}
        ${respHtml(lv)}
      </section>`;
      if (step) {
        h += `<section class="step" aria-label="${esc(t('ladder.up', { from: lvName(step.from), to: lvName(n) }))}">
          <div class="arrow" aria-hidden="true">▲</div>
          <div class="stepbody"><b>${t('ladder.up', { from: esc(lvName(step.from)), to: esc(lvName(n)) })}</b>
          <div class="kv"><span>${t('ladder.months')}</span><span>${t('ladder.monthsV', { n: step.months })}</span></div>
          <div class="kv"><span>${t('ladder.test')}</span><span>${esc(tx(step.test))}</span></div>
          <div class="kv"><span>${t('ladder.skills')}</span><span>${step.items.map(i => txh(i.t)).join('<br>')}</span></div></div>
        </section>`;
      }
    }
    h += `<section class="card"><h3>${t('ladder.common')}</h3><ol class="common">${L.COMMON.map(c => `<li>${esc(tx(c))}</li>`).join('')}</ol><p class="note">${esc(tx(L.NO_SALES_TARGET))}</p></section>`;
    h += basicsHtml() + `<section class="card"><h3>${t('ladder.rules')}</h3><dl class="rules">${L.RULES.map(r => `<dt>${esc(tx(r[0]))}</dt><dd>${esc(tx(r[1]))}</dd>`).join('')}</dl></section>`;
    return h;
  }

  // ---------- 最初に使い方を選ぶ ----------
  function viewChoose() {
    return `<section class="card"><h2>${t('mode.title')}</h2><p>${t('mode.lead')}</p>
      <div class="choose">
        <button class="pick" data-act="pickStaff"><b>${t('mode.staff')}</b><span>${t('mode.staffHelp')}</span></button>
        <button class="pick" data-act="pickKen"><b>${t('mode.ken')}</b><span>${t('mode.kenHelp')}</span></button>
        <button class="pick" data-act="demo"><b>${t('demo.start')}</b><span>${t('demo.help')}</span></button>
      </div></section>`;
  }

  // ---------- ケンさん：鍵がないとき ----------
  function viewGate() {
    if (sec.box) {
      return `<section class="card"><h2>${t('lock.title')}</h2><p>${t('lock.help')}</p>
        <form data-form="unlock" class="stack"><label>${t('pw.label')}<input type="password" id="pwIn" autocomplete="current-password" required></label>
        <button class="b">${t('lock.unlock')}</button></form>
        <details class="small"><summary>${t('lock.forgot')}</summary><p>${t('lock.forgotHelp')}</p>
        <form data-form="usecode" class="stack"><label>${t('rec.title')}<input id="codeIn" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" required></label>
        <button class="b">${t('rec.open')}</button></form>
        <p class="muted">${t('lock.noCode')}</p><button class="b danger" data-act="wipe">${t('set.wipe')}</button></details></section>`;
    }
    return `<section class="card"><h2>${t('pw.setTitle')}</h2><p>${t('pw.setHelp')}</p><p class="note">${t('pw.warn')}</p>
      <form data-form="setpw" class="stack"><label>${t('pw.label')}<input type="password" id="pw1" autocomplete="new-password" required></label>
      <label>${t('pw.again')}<input type="password" id="pw2" autocomplete="new-password" required></label>
      <p class="muted small">${t('pw.rule')}</p><button class="b">${t('pw.set')}</button></form>
      <button class="b ghost" data-act="pickReset">${t('mode.back')}</button></section>`;
  }

  // ---------- 回復コード：1回だけ見せる・回復コードで開いた後に新しいパスワード ----------
  function viewCode() {
    const c = ui.code;
    return `<section class="card"><h2>${t('rec.showTitle')}</h2><p><b>${t('rec.who.' + c.slot)}</b></p>
      <p class="code big" aria-label="${esc(t('rec.title'))}">${esc(c.code)}</p>
      <p class="small">${t('rec.showHelp')}</p>${c.slot === 'help' ? `<p class="note">${t('rec.helpHand')}</p>` : ''}
      <button class="b big" data-act="codeDone">${t('rec.written')}</button></section>`;
  }
  function viewReset() {
    return `<section class="card"><h2>${t('rec.newPwTitle')}</h2><p>${t('rec.newPwHelp')}</p>
      <form data-form="resetpw" class="stack"><label>${t('pwc.new')}<input type="password" id="rp1" autocomplete="new-password" required></label>
      <label>${t('pw.again')}<input type="password" id="rp2" autocomplete="new-password" required></label>
      <p class="muted small">${t('pw.rule')}</p><button class="b">${t('pw.set')}</button></form></section>`;
  }
  function recCard() {
    const row = slot => {
      const has = B.hasCode(sec.box, slot);
      return `<div class="recrow"><div><b>${t('rec.who.' + slot)}</b><div class="small muted">${has ? t('rec.made', { d: esc(sec.box.codes[slot] || '') }) : t('rec.none')}</div></div>
        <div class="row tight"><button class="b ghost" data-act="makeCode" data-slot="${slot}">${has ? t('rec.remake') : t('rec.make')}</button>${slot === 'help' && has ? `<button class="b ghost" data-act="dropCode">${t('rec.drop')}</button>` : ''}</div></div>`;
    };
    return `<section class="card"><h3>${t('rec.title')}</h3><p class="small">${t('rec.cardHelp')}</p>${row('ken')}${row('help')}<p class="muted small">${t('rec.remakeNote')}</p></section>`;
  }

  // ---------- スタッフの追加・編集 ----------
  function viewForm() {
    const f = ui.form; const s = f.id ? st.staff.find(x => x.id === f.id) : null;
    return `<section class="card"><h2>${s ? t('staff.edit') : t('staff.add')}</h2>
      <form data-form="staff" class="stack">
        <label>${t('staff.name')}<input id="fName" maxlength="60" required value="${esc(s ? s.name : '')}" autocomplete="off"></label>
        <label>${t('staff.level')}<select id="fLevel">${L.LEVELS.map(l => `<option value="${l.level}"${(s ? s.level : 1) === l.level ? ' selected' : ''}>${l.level} ${esc(tx(l.name))}</option>`).join('')}</select></label>
        <label>${t('rv.payStep')}<select id="fPay"><option value="">${t('rv.payUnset')}</option>${Array.from({ length: L.PAY_STEPS }, (_, i) => i + 1).map(n => `<option value="${n}"${s && s.payStep === n ? ' selected' : ''}>${t('rv.payStepV', { n })}</option>`).join('')}</select></label>
        <label>${t('staff.since')}<input type="date" id="fSince" required value="${esc(s ? s.since : M.today())}"></label>
        <p class="muted small">${t('staff.sinceHelp')}</p>
        <div class="row"><button class="b">${t('btn.save')}</button><button type="button" class="b ghost" data-act="cancelForm">${t('btn.cancel')}</button></div>
        ${s ? `<button type="button" class="b danger" data-act="delStaff" data-id="${s.id}">${t('staff.delete')}</button>` : ''}
      </form></section>`;
  }

  // ---------- 画面2：技術のチェック表（ケンさんが合格をつける） ----------
  function viewCheck() {
    if (ui.form) return viewForm();
    let h = M.backupDue(st) ? `<p class="note warn">${t('backup.due')} <button class="linkbtn" data-act="tab" data-t="settings">${t('backup.go')}</button></p>` : '';
    h += `<section class="card"><div class="head"><h2>${t('check.title')}</h2><button class="b" data-act="addStaff">＋ ${t('staff.add')}</button></div>${staffChips()}</section>`;
    const s = selected(); if (!s) return h;
    const p = M.progress(s);
    h += `<section class="card"><div class="head"><div>${badge(s.level)} <b>${esc(s.name)}</b> ・ ${esc(lvName(s.level))}${payText(s)}<div class="muted small">${sinceText(s)}</div></div>
      <button class="b ghost" data-act="editStaff" data-id="${s.id}">${t('staff.edit')}</button></div>`;
    const lp = M.lastPromotion(s);
    if (lp) h += `<p class="note">${t('undo.note', { d: esc(lp.date), from: esc(lvName(lp.level)) })} <button class="linkbtn" data-act="undoPromote">${t('undo.go')}</button></p>`;
    if (p.top) return h + `<p class="ok">${t('check.top')}</p></section>`;
    h += `<h3>${t('check.skillsFor', { to: esc(lvName(p.next)) })}</h3><p class="muted small">${t('check.tapHelp')}</p><ul class="checks">`;
    for (const it of p.items) {
      h += `<li><button class="tick${it.ok ? ' on' : ''}" data-act="tick" data-item="${it.id}" aria-pressed="${it.ok}">
        <span class="box" aria-hidden="true">${it.ok ? '✓' : ''}</span><span class="lbl">${txh(it.t)}</span>
        <span class="st">${it.ok ? t('check.passedOn', { d: esc(it.date) }) : t('check.notYet')}</span></button>${critHtml(it.id)}</li>`;
    }
    h += `</ul><h3>${t('check.other')}</h3><ul class="checks">
      <li><div class="tick static${p.timeOk ? ' on' : ''}"><span class="box" aria-hidden="true">${p.timeOk ? '✓' : ''}</span><span class="lbl">${t('check.time', { n: p.monthsNeed })}</span>
        <span class="st">${p.timeOk ? t('check.timeOk') : t('check.timeLeft', { n: p.monthsLeft })}</span></div></li>
      <li><button class="tick${p.evalOk ? ' on' : ''}" data-act="flag" data-k="evalOk" aria-pressed="${p.evalOk}"><span class="box" aria-hidden="true">${p.evalOk ? '✓' : ''}</span><span class="lbl">${t('check.eval')}</span><span class="st">${p.evalOk ? t('check.yes') : t('check.notYet')}</span></button></li>
      <li><button class="tick${p.testOk ? ' on' : ''}" data-act="flag" data-k="testOk" aria-pressed="${p.testOk}"><span class="box" aria-hidden="true">${p.testOk ? '✓' : ''}</span><span class="lbl">${t('check.test')}：${esc(tx(p.step.test))}</span><span class="st">${p.testOk ? t('check.yes') : t('check.notYet')}</span></button></li>
    </ul><p class="small"><button class="linkbtn" data-act="tab" data-t="eval">${t('rv.open')}</button></p>`;
    h += p.ready
      ? `<p class="okbox">${t('check.ready', { to: esc(lvName(p.next)) })}${p.timeOk ? '' : '<br>' + t('check.earlyNote')}</p><button class="b big" data-act="promote" data-id="${s.id}">${t('check.promote', { to: esc(lvName(p.next)) })}</button>`
      : `<p class="muted">${t('check.notReady')}</p>`;
    return h + '</section>';
  }

  // ---------- 画面：半期の評価シート（スプレッドシート「個人評価」と同じ形。入れるたびに保存） ----------
  const num1 = n => { const s = n.toFixed(1); return lang === 'vi' ? s.replace('.', ',') : s; };
  function rvPeriods(s) {
    const cur = M.periodOf(M.today());
    return [...new Set([cur, M.prevPeriod(cur)].concat(s.reviews.map(r => r.period)))].sort().reverse();
  }
  function rvResultHtml(s, r) {
    const x = M.reviewResult(r);
    let h = `<p><b>${x.ken === null ? t('rv.needMore', { n: L.REVIEW_RULE.minItems, c: x.kenCount }) : t('rv.kenAvgV', { a: num1(x.ken), c: x.kenCount })}</b></p>
      <p class="small">${t('rv.selfAvgV', { a: x.self === null ? '—' : num1(x.self), c: x.selfCount })}</p>`;
    if (x.ken !== null) {
      h += x.examOk ? `<p class="okbox">${t('rv.examOk')}</p>` : `<p class="muted">${t('rv.examNg')}</p>`;
      h += `<p class="small">${x.raise === 2 ? t('rv.raise2') : x.raise === 1 ? t('rv.raise1') : t('rv.raise0')}<br><span class="muted">${t('rv.raiseNote')}</span></p>`;
      // 給与表の段階（号俸）：今 → 評価のあと
      const p = M.payPlan(s, r);
      if (p.applied) {
        h += `<p class="ok small">✓ ${t('rv.payDone', { a: p.applied.from, b: p.applied.to, d: esc(p.applied.date) })}</p>`;
        if (s.payStep === p.applied.to) h += `<button class="b ghost" data-act="rvPayUndo">${t('rv.payUndo')}</button>`;
      } else if (p.now === null) h += `<p class="muted small">${t('rv.payNeedStep')}</p>`;
      else {
        h += `<p class="paybox"><b>${t('rv.payPlanV', { a: p.now, b: p.after })}</b></p>`;
        if (p.after === L.PAY_STEPS) h += `<p class="muted small">${t('rv.pay5')}</p>`;
        if (p.after > p.now && r.level === s.level) h += `<button class="b" data-act="rvPay">${t('rv.payApply', { n: p.after })}</button>`;
      }
    }
    if (s.level < L.TOP && r.level === s.level) {
      if (s.evalOk) h += `<p class="ok small">✓ ${t('rv.checked')}</p>`;
      else if (x.examOk) h += `<button class="b" data-act="rvToCheck">${t('rv.toCheck')}</button>`;
    }
    return h + `<p class="muted small">${t('rv.useKen')}</p>`;
  }
  function viewEval() {
    let h = `<section class="card"><h2>${t('rv.title')}</h2><p class="small">${t('rv.lead')}</p>${staffChips()}</section>`;
    const s = selected(); if (!s) return h;
    const periods = rvPeriods(s);
    const p = periods.includes(ui.period) ? ui.period : periods[0];
    // まだ無い期は、何か入れた時に作る（開いただけでは記録を増やさない）
    const r = M.reviewFor(s, p, false) || M.newReview(p, s.level);
    const sel = (id, who) => `<select data-rv="${id}" data-f="${who}" aria-label="${esc(tx(L.REVIEW_ITEMS.find(i => i.id === id).name) + ' ・ ' + t(who === 'ken' ? 'rv.ken' : 'rv.self'))}"><option value="">—</option>${[5, 4, 3, 2, 1].map(n => `<option value="${n}"${r.items[id][who] === n ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
    h += `<section class="card" id="rvBox" data-period="${p}">
      <div class="head"><div>${badge(s.level)} <b>${esc(s.name)}</b> ・ ${esc(lvName(s.level))}${payText(s)}</div></div>
      <div class="stack">
        <label>${t('rv.period')}<select data-rvp>${periods.map(x => `<option value="${x}"${x === p ? ' selected' : ''}>${esc(M.periodLabel(x, t))}${s.reviews.some(y => y.period === x) ? ' ✓' : ''}</option>`).join('')}</select></label>
        ${r.level !== s.level ? `<p class="note">${t('rv.atLevel', { lv: esc(r.level + ' ' + lvName(r.level)) })}</p>` : ''}
        <label>${t('rv.payStep')}<select data-paystep><option value="">${t('rv.payUnset')}</option>${Array.from({ length: L.PAY_STEPS }, (_, i) => i + 1).map(n => `<option value="${n}"${s.payStep === n ? ' selected' : ''}>${t('rv.payStepV', { n })}</option>`).join('')}</select></label>
        <p class="muted small">${t('rv.payHelp')}</p>
        <label>${t('rv.tasks')}<textarea data-rv="tasks" rows="2" maxlength="400">${esc(r.tasks)}</textarea></label>
      </div>
      <details class="small rvscale"><summary>${t('rv.scale')}</summary><ul>${L.REVIEW_SCALE.map(x => `<li><b>${x.n}</b>　${esc(tx(x.t))}</li>`).join('')}</ul><p>${esc(tx(L.REVIEW_BASICS))}</p><ul>${L.BASICS.map(b => `<li><b>${esc(tx(b[0]))}</b>　${esc(tx(b[1]))}</li>`).join('')}</ul></details>`;
    for (const it of L.REVIEW_ITEMS) {
      h += `<fieldset class="rvitem"><legend>${esc(tx(it.name))}</legend>
        <ul class="small rvpoint">${it.point.map(p => `<li>${esc(tx(p))}</li>`).join('')}${(it.extra || []).filter(e => r.level >= e.from).map(e => `<li><b>${esc(tx(e.t))}</b></li>`).join('')}</ul>
        <div class="rvscores"><label>${t('rv.self')}${sel(it.id, 'self')}</label><label>${t('rv.ken')}${sel(it.id, 'ken')}</label></div>
        <label class="rvwhy">${t('rv.why')}<input data-rv="${it.id}" data-f="why" maxlength="200" autocomplete="off" value="${esc(r.items[it.id].why)}"></label></fieldset>`;
    }
    const recs = L.REVIEW_RECORDS.filter(x => r.level >= x.from);
    if (recs.length) h += `<fieldset class="rvitem rvrec"><legend>${t('rv.rec')}</legend><p class="small">${esc(tx(L.REVIEW_RECORDS_NOTE))}</p>${recs.map(x => `<label>${esc(tx(x.name))}<input data-rv="rec" data-f="${x.id}" inputmode="numeric" maxlength="16" autocomplete="off" value="${r.rec && r.rec[x.id] !== null ? r.rec[x.id] : ''}"></label>`).join('')}</fieldset>`;
    h += `<h3>${t('rv.result')}</h3><div id="rvResult" aria-live="polite">${rvResultHtml(s, r)}</div>
      <div class="stack"><label>${t('rv.note')}<textarea data-rv="note" rows="4" maxlength="1500">${esc(r.note)}</textarea></label></div>
      <p class="muted small">${t('rv.autosave')}</p></section>`;
    return h;
  }

  // ---------- 1人分の進み具合（ケンさんの端末でも、スタッフのスマホでも同じ形で出す） ----------
  function personView(s, opt) {
    opt = opt || {};
    const lv = L.level(s.level), p = M.progress(s);
    let h = `<section class="card me"><p class="muted small">${t('me.now')}</p>
      <div class="lvhead">${badge(s.level)}<div><b class="lvname">${esc(tx(lv.name))}</b><div class="muted small">${s.name ? esc(s.name) + ' ・ ' : ''}${sinceText(s)}</div></div></div>
      ${lv.commission ? `<p class="comm">${esc(tx(L.COMMISSION))}</p>` : ''}
      <h3>${t('ladder.duties')}</h3><ul class="duties">${lv.duties.map(d => `<li>${txh(d)}</li>`).join('')}</ul>${respHtml(lv)}</section>`;
    if (p.top) return h + `<section class="card"><p class="ok">${t('me.top')}</p></section>`;
    const left = p.items.filter(i => !i.ok), done = p.items.filter(i => i.ok);
    const pct = Math.round(p.passedCount / p.total * 100);
    h += `<section class="card"><p class="muted small">${t('me.next')}</p><div class="lvhead">${badge(p.next)}<b class="lvname">${esc(lvName(p.next))}</b></div>
      <div class="bar" role="progressbar" aria-label="${esc(t('me.skillsCount', { a: p.passedCount, b: p.total }))}" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.passedCount}"><span style="width:${pct}%"></span></div>
      <p class="small">${t('me.skillsCount', { a: p.passedCount, b: p.total })}</p>`;
    if (p.ready) h += `<p class="okbox">${t('me.ready')}</p>`;
    h += `<h3>${t('me.left')}</h3><ul class="left">`;
    for (const i of left) h += `<li>○ ${txh(i.t)}${critHtml(i.id)}</li>`;
    if (!p.timeOk) h += `<li>○ ${t('me.time', { n: p.monthsLeft })}</li>`;
    if (!p.evalOk) h += `<li>○ ${t('me.eval')}</li>`;
    if (!p.testOk) h += `<li>○ ${t('me.test', { x: esc(tx(p.step.test)) })}</li>`;
    if (!left.length && p.timeOk && p.evalOk && p.testOk) h += `<li class="ok">${t('me.nothing')}</li>`;
    h += '</ul>';
    if (!p.timeOk && p.skillsOk) h += `<p class="muted small">${t('check.earlyNote')}</p>`;
    if (done.length) h += `<h3>${t('me.done')}</h3><ul class="done">${done.map(i => `<li>✓ ${txh(i.t)}${opt.card ? '' : ` <span class="muted small">${esc(i.date)}</span>`}</li>`).join('')}</ul>`;
    h += `<p class="note">${esc(tx(L.NO_SALES_TARGET))}</p></section>`;
    return h;
  }

  // ---------- 画面3（ケンさんの端末）：スタッフ本人の画面・本人コード ----------
  function viewMe() {
    if (ui.focus) { const s = st.staff.find(x => x.id === ui.focus); return s ? personView(s) : ''; }
    let h = `<section class="card"><h2>${t('me.title')}</h2>${staffChips()}</section>`;
    const s = selected(); if (!s) return h;
    h += `<section class="card"><div class="row tight"><button class="b" data-act="focus" data-id="${s.id}">👁 ${t('focus.start')}</button></div><p class="muted small">${t('focus.help')}</p>
      <h3>${t('code.title')}</h3><p class="code" aria-label="${esc(t('code.title'))}">${esc(M.encodeCard(s))}</p><p class="small">${t('code.kenHelp')}</p></section>`;
    return h + personView(s);
  }

  // ---------- 画面3（スタッフのスマホ）：わたし ----------
  function viewMine() {
    if (mode !== 'staff') return viewChoose();
    if (!card) {
      return `<section class="card"><h2>${t('mine.title')}</h2>${cardErr ? `<p class="note warn">${t('err.' + cardErr)}</p>` : ''}<p>${t('mine.lead')}</p>
        <form data-form="card" class="stack"><label>${t('code.title')}<input id="cardIn" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="K3-6B7-1F-6DN-Q2" required></label>
        <button class="b">${t('code.enter')}</button></form><p class="muted small">${t('mine.privacy')}</p></section>`;
    }
    return `<section class="card"><h2>${t('mine.title')}</h2><p class="small">${t('mine.asOf', { d: esc(card.issued) })}</p><p class="muted small">${t('mine.update')}</p>
      <button class="b ghost" data-act="newCard">${t('code.new')}</button></section>` + personView(card.staff, { card: true });
  }

  // ---------- データを消されないように（iPhone はホーム画面に入れないと、7日使わないと消されることがある） ----------
  const store = { persisted: null, standalone: false };
  async function askKeep() {
    store.standalone = !!((root.matchMedia && root.matchMedia('(display-mode: standalone)').matches) || root.navigator.standalone);
    try {
      const S = root.navigator.storage;
      if (S && S.persisted) { store.persisted = await S.persisted(); if (!store.persisted && S.persist) store.persisted = await S.persist(); }
    } catch (e) { store.persisted = null; }
    if (ui.tab === 'settings') render();
  }
  function keepCard() {
    const ok = store.persisted === true || store.standalone;
    return `<section class="card"><h3>${t('keep.title')}</h3>
      <p class="${ok ? 'ok' : 'warntext'}">${ok ? '✓ ' + t('keep.ok') : '! ' + t('keep.ng')}</p>
      <p class="small">${t('keep.help')}</p></section>`;
  }

  // ---------- 設定 ----------
  function viewSettingsKen() {
    return `<section class="card"><h2>${t('set.title')}</h2>
      <p class="ok">🔒 ${t('set.encrypted')}</p><p class="small">${t('set.local')}</p>
      <div class="row"><button class="b ghost" data-act="lock">${t('set.lockNow')}</button></div>
      <p class="muted small">${t('set.autoLock', { n: AUTO_LOCK_MIN })}</p></section>
      ${recCard()}
      ${keepCard()}
      <section class="card"><h3>${t('set.backup')}</h3><p class="small">${t('set.backupHelp')}</p>
      <p class="small${M.backupDue(st) ? ' warntext' : ''}">${st.lastBackup ? t('backup.last', { d: esc(st.lastBackup) }) : t('backup.never')}</p>
      <div class="row"><button class="b" data-act="backup">${t('set.backupSave')}</button><label class="b ghost file">${t('set.restore')}<input type="file" id="restoreIn" accept=".json,application/json" hidden></label></div></section>
      <section class="card"><h3>${t('pwc.title')}</h3><p class="small">${t('pwc.help')}</p>
      <form data-form="chpw" class="stack"><label>${t('pwc.current')}<input type="password" id="pwc0" autocomplete="current-password" required></label>
      <label>${t('pwc.new')}<input type="password" id="pwc1" autocomplete="new-password" required></label>
      <label>${t('pw.again')}<input type="password" id="pwc2" autocomplete="new-password" required></label>
      <p class="muted small">${t('pw.rule')}</p><button class="b">${t('pwc.go')}</button></form></section>
      <section class="card"><h3>${t('set.excel')}</h3><p class="small">${t('set.excelHelp')}</p><button class="b" data-act="excel">${t('set.excelSave')}</button></section>
      <section class="card"><h3>${t('set.danger')}</h3><p class="small">${t('pw.warn')}</p><button class="b danger" data-act="wipe">${t('set.wipe')}</button></section>`;
  }
  function viewSettingsDemo() {
    return `<section class="card"><h2>${t('set.title')}</h2><p>${t('demo.setHelp')}</p>
      <button class="b" data-act="endDemo">${t('demo.end')}</button></section>`;
  }
  function viewSettingsOther() {
    return `<section class="card"><h2>${t('set.title')}</h2><p class="small">${t('set.localStaff')}</p>
      ${card ? `<button class="b danger" data-act="delCard">${t('code.delete')}</button>` : ''}</section>
      <section class="card"><h3>${t('mode.switch')}</h3><p class="small">${t('mode.switchHelp')}</p>
      <button class="b ghost" data-act="pickKen">${t('mode.ken')}</button>${mode === 'staff' ? '' : ` <button class="b ghost" data-act="pickStaff">${t('mode.staff')}</button>`}</section>`;
  }

  // ---------- 全体 ----------
  function tabsFor() {
    if (ui.focus) return [];
    if (mode === 'ken' || mode === 'demo') return [['ladder', 'tab.ladder', '▤'], ['check', 'tab.check', '✓'], ['eval', 'tab.eval', '★'], ['me', 'tab.me', '☺'], ['settings', 'tab.settings', '⚙']];
    return [['ladder', 'tab.ladder', '▤'], ['mine', 'tab.mine', '☺'], ['settings', 'tab.settings', '⚙']];
  }
  function render() {
    doc.documentElement.lang = lang;
    doc.title = t('app.title');
    const tabs = tabsFor();
    if (!ui.focus && !tabs.some(x => x[0] === ui.tab)) ui.tab = 'ladder';
    $('#top').innerHTML = `<div class="brand"><b>${t('app.title')}</b><span class="small">JOBY HAIR${mode === 'ken' ? ' ・ ' + t('mode.kenShort') : mode === 'staff' ? ' ・ ' + t('mode.staffShort') : mode === 'demo' ? ' ・ ' + t('demo.short') : ''}</span></div>
      <div class="langs" role="group" aria-label="Language">${[['vi', 'VI'], ['ja', '日本'], ['en', 'EN']].map(([k, n]) => `<button class="lang${k === lang ? ' on' : ''}" data-act="lang" data-l="${k}" aria-pressed="${k === lang}" lang="${k}">${n}</button>`).join('')}</div>`;
    $('#nav').className = 'nav n' + (tabs.length || 1);
    $('#nav').innerHTML = ui.focus
      ? `<button class="tab on" data-act="unfocus"><span aria-hidden="true">🔒</span>${t('focus.end')}</button>`
      : tabs.map(([k, key, ic]) => `<button class="tab${ui.tab === k ? ' on' : ''}" data-act="tab" data-t="${k}" aria-current="${ui.tab === k ? 'page' : 'false'}"><span aria-hidden="true">${ic}</span>${t(key)}</button>`).join('');
    let h;
    if (mode === 'ken' && st && ui.reset) h = viewReset();
    else if (mode === 'ken' && st && ui.code) h = viewCode();
    else if (ui.focus && st) h = viewMe();
    else if (ui.tab === 'ladder') h = viewLadder();
    else if (ui.tab === 'mine') h = viewMine();
    else if (mode === 'ken' && (!sec.ring || !st)) h = viewGate();
    else if (ui.tab === 'settings') h = mode === 'ken' ? viewSettingsKen() : mode === 'demo' ? viewSettingsDemo() : viewSettingsOther();
    else h = ui.tab === 'check' ? viewCheck() : ui.tab === 'eval' ? viewEval() : viewMe();
    const demoBar = mode === 'demo' ? `<p class="note warn demo">${t('demo.banner')} <button class="linkbtn" data-act="endDemo">${t('demo.end')}</button></p>` : '';
    $('#main').innerHTML = `<div id="msg" class="msg"></div>` + demoBar + h;
    renderMsg();
    $('#foot').textContent = mode === 'ken' ? t('app.foot') : mode === 'demo' ? t('demo.foot') : t('app.footStaff');
  }

  function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = doc.createElement('a'); a.href = url; a.download = name; doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function go(tab) { ui.tab = tab; ui.form = null; render(); root.scrollTo(0, 0); }

  // ---------- 操作 ----------
  doc.addEventListener('click', async e => {
    if (lockIfIdle()) return; sec.last = Date.now();
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'lang') { lang = b.dataset.l; ls.set(M.LANG_KEY, lang); render(); return; }
    if (act === 'tab') { if (!ui.focus) go(b.dataset.t); return; }
    if (act === 'pickStaff') { if (mode === 'ken') return; setMode('staff'); go('mine'); return; }
    if (act === 'pickKen') { if (card && !(await ask(t('confirm.toKen')))) return; setMode('ken'); go('check'); return; }
    if (act === 'pickReset') { if (sec.box) return; setMode(null); go('mine'); return; }
    if (act === 'newCard' || act === 'delCard') {
      if (act === 'delCard' && !(await ask(t('confirm.delCard')))) return;
      card = null; ls.del(M.CARD_KEY); go('mine'); return;
    }
    if (act === 'wipe') {
      if (!(await ask(t('confirm.wipe')))) return;
      ls.del(M.KEY); sec.box = null; lock(); flash(t('msg.wiped')); return;
    }
    if (act === 'demo') { startDemo(); go('check'); return; }
    if (act === 'endDemo') { endDemo(); go('ladder'); return; }
    if (act === 'unfocus' && mode === 'demo') { ui.focus = null; go('me'); return; }
    if (act === 'unfocus') {
      const pw = await askPassword(t('focus.pw')); if (pw === null) return;
      await sec.saving;
      if (await B.checkPassword(sec.box, pw)) { ui.focus = null; go('me'); } else flash(t('msg.badPw'), true);
      return;
    }
    if (!st || ui.focus) return;
    if (act === 'codeDone') { if (!(await ask(t('rec.confirmWritten')))) return; ui.code = null; go('settings'); return; }
    if (ui.code || ui.reset) return;
    if (act === 'makeCode' || act === 'dropCode') {
      const slot = b.dataset.slot || 'help';
      if (act === 'makeCode' && B.hasCode(sec.box, slot) && !(await ask(t('rec.confirmRemake')))) return;
      if (act === 'dropCode' && !(await ask(t('rec.confirmDrop')))) return;
      const pw = await askPassword(t('rec.pw')); if (pw === null) return;
      await sec.saving;
      if (!(await B.checkPassword(sec.box, pw))) { flash(t('msg.badPw'), true); return; }
      if (act === 'dropCode') { await keep(box => B.dropCode(box, 'help')); render(); flash(t('rec.dropped')); return; }
      await showNewCode(slot); return;
    }
    const s = selected();
    if (act === 'sel') { ui.sel = b.dataset.id; ui.period = null; render(); return; }
    if (act === 'rvToCheck' && s) { s.evalOk = true; save(); render(); flash(t('rv.toCheckDone')); return; }
    if ((act === 'rvPay' || act === 'rvPayUndo') && s && $('#rvBox')) {
      const r = M.reviewFor(s, $('#rvBox').dataset.period, false); if (!r) return;
      if (act === 'rvPay' ? M.applyPayStep(s, r) : M.undoPayStep(s, r)) { save(); render(); flash(t(act === 'rvPay' ? 'rv.payApplied' : 'rv.payUndone', { n: s.payStep })); }
      return;
    }
    if (act === 'focus') {
      await save(false);
      ui.focus = b.dataset.id; render(); root.scrollTo(0, 0); return;
    }
    if (act === 'addStaff') { ui.form = { id: null }; render(); return; }
    if (act === 'editStaff') { ui.form = { id: b.dataset.id }; render(); return; }
    if (act === 'cancelForm') { ui.form = null; render(); return; }
    if (act === 'delStaff') {
      const x = st.staff.find(y => y.id === b.dataset.id);
      if (!x || !(await ask(t('confirm.delStaff', { name: x.name })))) return;
      st.staff = st.staff.filter(y => y.id !== x.id); ui.form = null; ui.sel = null; save(); render(); return;
    }
    if (act === 'tick' && s) {
      const on = !s.passed[b.dataset.item];
      if (!on && !(await ask(t('confirm.untick')))) return;
      M.setPassed(s, b.dataset.item, on); save(); render(); return;
    }
    if (act === 'flag' && s) { s[b.dataset.k] = !s[b.dataset.k]; save(); render(); return; }
    if (act === 'promote' && s) {
      const to = lvName(s.level + 1);
      if (!(await ask(t('confirm.promote', { name: s.name, to })))) return;
      if (M.promote(s)) { save(); render(); flash(t('msg.promoted', { name: s.name, to })); }
      return;
    }
    if (act === 'undoPromote' && s) {
      const lp = M.lastPromotion(s); if (!lp) return;
      if (!(await ask(t('confirm.undo', { name: s.name, from: lvName(lp.level) })))) return;
      if (M.undoPromote(s)) { save(); render(); flash(t('msg.undone', { name: s.name, from: lvName(s.level) })); }
      return;
    }
    if (act === 'lock') { lock(); return; }
    if (act === 'backup') {
      // 鍵箱ごと書き出す：パスワードでも、回復コードでも開ける
      st.lastBackup = M.today(); await save(false);
      download(`ken-salon-roles-backup-${M.today()}.json`, JSON.stringify(sec.box), 'application/json');
      render(); flash(t('msg.backedUp'));
      return;
    }
    if (act === 'excel') {
      if (!(await ask(t('confirm.excel')))) return;
      const bytes = X.writeXlsx(M.exportSheets(st, lang, t));
      download(`ken-salon-roles-${M.today()}.xlsx`, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
  });

  doc.addEventListener('submit', async e => {
    const f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault(); if (lockIfIdle()) return; sec.last = Date.now();
    const kind = f.dataset.form;
    if (kind === 'card') {
      try {
        const c = M.decodeCard($('#cardIn').value);
        if (card && c.issued < card.issued && !(await ask(t('confirm.olderCard')))) return;
        card = c; cardErr = ''; ls.set(M.CARD_KEY, c.code); render(); flash(t('msg.cardOk'));
      } catch (er) { flash(t('err.' + (er.message || 'card-format')), true); }
      return;
    }
    if (kind === 'unlock') {
      const pw = $('#pwIn').value;
      let r;
      try { r = await B.openWithPassword(sec.box, pw); } catch (er) { flash(t('msg.badPw'), true); return; }
      if (r.legacy) {
        // 前の形（パスワードだけ）：鍵箱に作り直して、回復コードを作る
        const c = await B.create(pw, M.normalize(r.obj));
        startSession({ obj: r.obj, sess: c.sess }); await keep(() => c.box); await showNewCode('ken'); askKeep(); return;
      }
      startSession(r); render(); askKeep();
      return;
    }
    if (kind === 'usecode') {
      try { const r = await B.openWithCode(sec.box, $('#codeIn').value); startSession(r); ui.reset = { slot: r.slot }; render(); }
      catch (er) { flash(t('rec.bad'), true); }
      return;
    }
    if (kind === 'setpw' || kind === 'chpw' || kind === 'resetpw') {
      const ids = { setpw: ['pw1', 'pw2'], chpw: ['pwc1', 'pwc2'], resetpw: ['rp1', 'rp2'] }[kind];
      const p1 = $('#' + ids[0]).value, p2 = $('#' + ids[1]).value;
      const errs = V.checkPassword(p1); if (p1 !== p2) errs.push('mismatch');
      if (errs.length) { flash(errs.map(x => t('pwerr.' + x)).join(' / '), true); return; }
      const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = t('pw.making');
      const sess = { m: sec.m, ring: sec.ring };
      if (kind === 'chpw') {
        await sec.saving;
        if (!(await B.checkPassword(sec.box, $('#pwc0').value))) { btn.disabled = false; btn.textContent = t('pwc.go'); flash(t('pwc.badCurrent'), true); return; }
        await keep(box => B.setPassword(box, sess, p1)); render(); flash(t('pwc.done'));
        return;
      }
      if (kind === 'resetpw') {
        const slot = ui.reset.slot;
        await keep(box => B.setPassword(box, sess, p1)); ui.reset = null;
        // あなた用のコードを使ったら、作り直す（使ったコードは人に見られたかもしれないため）
        if (slot === 'ken') { await showNewCode('ken'); flash(t('rec.newPwDone')); }
        else { render(); flash(t('rec.newPwDone') + ' ' + t('rec.usedHelp')); }
        return;
      }
      const c = await B.create(p1, M.emptyState());
      startSession({ obj: M.emptyState(), sess: c.sess }); await keep(() => c.box);
      await showNewCode('ken'); flash(t('msg.pwSet')); askKeep();
      return;
    }
    if (kind === 'staff' && st) {
      const name = $('#fName').value.trim(); if (!name) return;
      const level = Number($('#fLevel').value), since = $('#fSince').value, pay = $('#fPay').value;
      if (ui.form.id) { const s = st.staff.find(x => x.id === ui.form.id); if (s) { s.name = name.slice(0, 60); s.level = level; M.setPayStep(s, pay); if (/^\d{4}-\d{2}-\d{2}$/.test(since)) s.since = since; } }
      else { const s = M.newStaff({ name, level, since, payStep: pay }); st.staff.push(s); ui.sel = s.id; }
      ui.form = null; save(); render();
    }
  });

  doc.addEventListener('change', async e => {
    // 評価シート：期を変える・点や文を入れる（入れるたびに保存）
    const el = e.target;
    if (st && !ui.focus && (el.matches('[data-rvp]') || el.matches('[data-rv]') || el.matches('[data-paystep]'))) {
      if (lockIfIdle()) return; sec.last = Date.now();
      if (el.matches('[data-rvp]')) { ui.period = el.value; render(); return; }
      const s = selected(), box = $('#rvBox'); if (!s || !box) return;
      if (el.matches('[data-paystep]')) {
        M.setPayStep(s, el.value); save();
        $('#rvResult').innerHTML = rvResultHtml(s, M.reviewFor(s, box.dataset.period, false) || M.newReview(box.dataset.period, s.level));
        return;
      }
      const r = M.reviewFor(s, box.dataset.period, true);
      if (M.setReview(r, el.dataset.rv, el.dataset.f, el.value)) { save(); $('#rvResult').innerHTML = rvResultHtml(s, r); }
      return;
    }
    if (el.id !== 'restoreIn' || !st) return;
    const file = e.target.files[0]; if (!file) return;
    try {
      const env = JSON.parse(await file.text());
      if (!B.isBox(env) && !B.isLegacy(env)) throw new Error('not-sealed');
      const pw = await askPassword(t('pw.restore')); if (pw === null) return;
      // パスワードで開けなければ、回復コードとして試す
      let r, byCode = false;
      try { r = await B.openWithPassword(env, pw); }
      catch (e1) { if (!B.cleanCode(pw)) throw e1; r = await B.openWithCode(env, pw); byCode = true; }
      if (!(await ask(t('confirm.restore', { n: (r.obj.staff || []).length })))) return;
      ui.sel = null;
      if (r.legacy) {
        const c = await B.create(pw, M.normalize(r.obj));
        startSession({ obj: r.obj, sess: c.sess }); await keep(() => c.box); await showNewCode('ken'); flash(t('msg.restored')); return;
      }
      startSession(r); await keep(() => env);
      if (byCode) ui.reset = { slot: r.slot };
      render(); flash(t('msg.restored'));
    } catch (er) { flash(t('msg.restoreFail'), true); }
  });

  // 自動ロック：10分さわらないとき。アプリを閉じて戻った瞬間にも確かめる（裏にいる間はタイマーが止まるため）
  function lockIfIdle() { if (sec.ring && Date.now() - sec.last > AUTO_LOCK_MIN * 60000) { lock(); return true; } return false; }
  ['keydown', 'touchstart'].forEach(ev => doc.addEventListener(ev, () => { if (!lockIfIdle()) sec.last = Date.now(); }, { passive: true, capture: true }));
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') lockIfIdle(); });
  root.addEventListener('pageshow', () => lockIfIdle());
  setInterval(lockIfIdle, 30000);
  if (mode === 'ken' || mode === 'staff') askKeep();

  // URL の後ろに ?demo を付けると、デモで開く
  if (/[?&]demo(=|&|$)/.test(root.location.search)) { startDemo(); ui.tab = 'check'; }
  render();
  root.KS_APP = { render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
