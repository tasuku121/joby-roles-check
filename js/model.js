/* データの形と計算（画面を持たない。tests から直接試せる）
 * state = { v:1, staff:[{ id, name, level, since:'YYYY-MM-DD', passed:{ itemId:'YYYY-MM-DD' }, evalOk, testOk, payStep:給与表の段階1〜5かnull, history:[{ level, date }], reviews:[半期の評価] }] }
 * 名前はケンさんが端末で入れる。リポジトリには入れない。給与は段階（号俸）の番号だけで、金額は扱わない。 */
(function (root) {
  'use strict';
  const L = (typeof module === 'object' && module.exports) ? require('./ladder.js') : root.HR.ladder;

  const KEY = 'ken-salon-roles';
  const LANG_KEY = 'ken-salon-roles-lang';
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;

  function today() { return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); } // ホーチミン時間（UTC+7）
  function emptyState() { return { v: 1, staff: [] }; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function newId() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // 給与表の段階（号俸）1〜5。まだ決めていなければ null。金額は持たない
  const stepOf = v => { const n = Number(v); return v !== null && v !== '' && Number.isInteger(n) && n >= 1 && n <= L.PAY_STEPS ? n : null; };
  function newStaff(o) {
    const lv = Math.min(L.TOP, Math.max(1, Number(o.level) || 1));
    return { id: o.id || newId(), name: String(o.name || '').trim().slice(0, 60), level: lv, since: isoRe.test(o.since) ? o.since : today(), payStep: stepOf(o.payStep), passed: {}, evalOk: false, testOk: false, history: [], reviews: [] };
  }

  // ---------- 半期の評価シート ----------
  // review = { period:'2026-2'（年-前期1/後期2）, level, date, tasks, items:{ finish:{ self, ken, why }, ... }, note }
  // 点は 1〜5 か null（見る機会が無かった）。給与の金額は持たない
  const periodRe = /^\d{4}-[12]$/;
  const LIM = { tasks: 400, why: 200, note: 1500 };
  function periodOf(date) { const d = isoRe.test(date) ? date : today(); return d.slice(0, 4) + '-' + (Number(d.slice(5, 7)) <= 6 ? 1 : 2); }
  function prevPeriod(p) { const [y, h] = p.split('-').map(Number); return h === 2 ? y + '-1' : (y - 1) + '-2'; }
  const score = v => { const n = Number(v); return v !== null && v !== '' && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; };
  const text = (v, n) => String(v == null ? '' : v).slice(0, n);
  // 別の記録（人数・金額）：0以上の整数。空は null
  const amount = v => { const s = String(v == null ? '' : v).replace(/[\s,.]/g, ''); if (s === '') return null; const n = Number(s); return Number.isInteger(n) && n >= 0 && n < 1e13 ? n : null; };
  const newRec = () => { const o = {}; for (const x of L.REVIEW_RECORDS) o[x.id] = null; return o; };
  function newReview(period, level) {
    const items = {}; for (const it of L.REVIEW_ITEMS) items[it.id] = { self: null, ken: null, why: '' };
    return { period: periodRe.test(period) ? period : periodOf(), level: Math.min(L.TOP, Math.max(1, Number(level) || 1)), date: today(), tasks: '', items, rec: newRec(), note: '' };
  }
  function cleanReview(r) {
    if (!r || !periodRe.test(r.period)) return null;
    const o = newReview(r.period, r.level);
    if (isoRe.test(r.date)) o.date = r.date;
    o.tasks = text(r.tasks, LIM.tasks); o.note = text(r.note, LIM.note);
    for (const it of L.REVIEW_ITEMS) { const x = (r.items || {})[it.id] || {}; o.items[it.id] = { self: score(x.self), ken: score(x.ken), why: text(x.why, LIM.why) }; }
    for (const x of L.REVIEW_RECORDS) o.rec[x.id] = amount((r.rec || {})[x.id]);
    const a = r.applied;
    if (a && stepOf(a.from) && stepOf(a.to) && isoRe.test(a.date)) o.applied = { from: a.from, to: a.to, date: a.date };
    return o;
  }
  // その期の評価（無ければ作って足す）
  function reviewFor(s, period, create) {
    let r = s.reviews.find(x => x.period === period);
    if (!r && create) { r = newReview(period, s.level); s.reviews.push(r); s.reviews.sort((a, b) => a.period < b.period ? 1 : -1); }
    return r || null;
  }
  // 1つの欄を書き換える（画面から。値は確かめてから入れる）
  function setReview(r, item, field, value) {
    if (item === 'tasks' || item === 'note') { r[item] = text(value, LIM[item]); }
    else if (r.items[item] && (field === 'self' || field === 'ken')) r.items[item][field] = score(value);
    else if (r.items[item] && field === 'why') r.items[item].why = text(value, LIM.why);
    else if (item === 'rec' && L.REVIEW_RECORDS.some(x => x.id === field)) { if (!r.rec) r.rec = newRec(); r.rec[field] = amount(value); }
    else return false;
    r.date = today(); return true;
  }
  // 平均（4項目以上で出す。小数1桁）・受験できるか・昇給の段階（給与表のルール）
  function avgOf(r, who) {
    const v = L.REVIEW_ITEMS.map(it => r.items[it.id][who]).filter(n => n !== null);
    const avg = v.length >= L.REVIEW_RULE.minItems ? Math.round(v.reduce((a, b) => a + b, 0) * 10 / v.length) / 10 : null;
    return { avg, count: v.length, min: v.length ? Math.min.apply(null, v) : null };
  }
  function reviewResult(r) {
    const R = L.REVIEW_RULE, ken = avgOf(r, 'ken'), self = avgOf(r, 'self');
    const examOk = ken.avg !== null && ken.avg >= R.examAvg && ken.min >= R.examEach;
    let raise = null;
    if (ken.avg !== null) { raise = 0; for (const x of R.raise) if (ken.avg >= x.avg) { raise = x.steps; break; } }
    return { ken: ken.avg, kenCount: ken.count, self: self.avg, selfCount: self.count, examOk, raise };
  }
  // 評価のあとの段階（号俸）。now は今の段階、after は評価で上がった後（段階5で止まる）
  // applied：この評価で、もう段階を上げた（{ from, to, date }）。同じ評価で2回上げない
  function payPlan(s, r) {
    const x = reviewResult(r);
    if (r.applied) return { now: r.applied.from, after: r.applied.to, raise: r.applied.to - r.applied.from, applied: r.applied };
    const now = s.payStep;
    const after = now === null || x.raise === null ? null : Math.min(L.PAY_STEPS, now + x.raise);
    return { now, after, raise: x.raise, applied: null };
  }
  // 「段階を上げる」を押したとき。今の等級の評価で、段階が決まっていて、まだ上げていないときだけ
  function applyPayStep(s, r, date) {
    const p = payPlan(s, r);
    if (p.applied || p.after === null || r.level !== s.level) return false;
    r.applied = { from: p.now, to: p.after, date: date || today() };
    s.payStep = p.after;
    return true;
  }
  // 取り消し：その後に段階を直していないときだけ
  function undoPayStep(s, r) {
    if (!r.applied || s.payStep !== r.applied.to) return false;
    s.payStep = r.applied.from; delete r.applied;
    return true;
  }
  function setPayStep(s, v) { s.payStep = stepOf(v); return s; }

  // 「2026年 後期（7〜12月）」のような表示
  function periodLabel(p, t) { const [y, h] = p.split('-'); return t('rv.periodV', { y, h: h === '1' ? t('rv.h1') : t('rv.h2') }); }

  // 読み込んだデータを、壊れていても使える形にそろえる
  function normalize(st) {
    const out = emptyState();
    if (!st || !Array.isArray(st.staff)) return out;
    if (isoRe.test(st.lastBackup)) out.lastBackup = st.lastBackup;
    if (isoRe.test(st.changedAt)) out.changedAt = st.changedAt;
    for (const s of st.staff) {
      if (!s || typeof s !== 'object') continue;
      const n = newStaff(s);
      n.passed = {};
      if (s.passed && typeof s.passed === 'object') for (const k of Object.keys(s.passed)) if (isoRe.test(s.passed[k])) n.passed[k] = s.passed[k];
      n.evalOk = !!s.evalOk; n.testOk = !!s.testOk;
      n.history = Array.isArray(s.history) ? s.history.filter(h => h && isoRe.test(h.date)).map(h => { const o = { level: Number(h.level) || 1, date: h.date }; if (isoRe.test(h.since)) o.since = h.since; if ('evalOk' in h) { o.evalOk = !!h.evalOk; o.testOk = !!h.testOk; } if ('payStep' in h) o.payStep = stepOf(h.payStep); return o; }) : [];
      const seen = new Set();
      n.reviews = (Array.isArray(s.reviews) ? s.reviews : []).map(cleanReview).filter(r => r && !seen.has(r.period) && seen.add(r.period)).sort((a, b) => a.period < b.period ? 1 : -1);
      out.staff.push(n);
    }
    return out;
  }

  // since から asOf まで、満で何か月か
  function monthsBetween(since, asOf) {
    if (!isoRe.test(since) || !isoRe.test(asOf)) return 0;
    const [y1, m1, d1] = since.split('-').map(Number), [y2, m2, d2] = asOf.split('-').map(Number);
    let m = (y2 - y1) * 12 + (m2 - m1); if (d2 < d1) m--;
    return Math.max(0, m);
  }

  // 次の段までに残っていること
  function progress(s, asOf) {
    asOf = asOf || today();
    const step = L.stepFrom(s.level);
    if (!step) return { top: true, level: s.level };
    const items = step.items.map(it => ({ id: it.id, t: it.t, ok: !!s.passed[it.id], date: s.passed[it.id] || '' }));
    const passedCount = items.filter(i => i.ok).length;
    const monthsDone = monthsBetween(s.since, asOf);
    const monthsLeft = Math.max(0, step.months - monthsDone);
    const skillsOk = passedCount === items.length;
    return {
      top: false, level: s.level, next: s.level + 1, step, items, passedCount, total: items.length,
      monthsNeed: step.months, monthsDone, monthsLeft, timeOk: monthsLeft === 0,
      skillsOk, evalOk: !!s.evalOk, testOk: !!s.testOk,
      ready: skillsOk && !!s.evalOk && !!s.testOk // 期間は目安。試験に合格してケンさんが認めれば、期間の前でも上がれる
    };
  }

  function setPassed(s, itemId, on, date) {
    if (on) s.passed[itemId] = date || today(); else delete s.passed[itemId];
    return s;
  }

  // ケンさんが「上げる」を押したとき。条件が揃っていなければ何もしない
  function promote(s, date) {
    const p = progress(s, date);
    if (p.top || !p.ready) return false;
    s.history.push({ level: s.level, date: date || today(), since: s.since, evalOk: !!s.evalOk, testOk: !!s.testOk, payStep: s.payStep });
    // 給与表のルール：新しい等級の段階1から（今の給与のほうが高ければ、ケンさんがすぐ上の段階に直す）
    s.level += 1; s.since = date || today(); s.evalOk = false; s.testOk = false; if (s.payStep !== null) s.payStep = 1;
    return true;
  }

  // 直前の「上げる」を取り消せるか：上げてから7日以内で、その後に段を直していない
  const UNDO_DAYS = 7;
  function lastPromotion(s, asOf) {
    const h = s.history[s.history.length - 1];
    if (!h || h.level !== s.level - 1 || h.date !== s.since) return null;
    if (toDays(asOf || today()) - toDays(h.date) > UNDO_DAYS) return null;
    return h;
  }
  function undoPromote(s, asOf) {
    const h = lastPromotion(s, asOf); if (!h) return false;
    s.history.pop();
    s.level = h.level; s.since = isoRe.test(h.since) ? h.since : s.since; s.evalOk = !!h.evalOk; s.testOk = !!h.testOk;
    if ('payStep' in h) s.payStep = stepOf(h.payStep);
    return true;
  }

  // ---------- 本人コード ----------
  // ケンさんの端末から、スタッフ本人のスマホへ「自分の進み具合」だけを渡す短いコード。
  // 名前は入れない。インターネットを通さず、画面を見て打ち込むか、本人が自分で受け取る。
  // 形：K<段>-<今の段になった日>-<合格の印>-<コードを作った日>-<確かめ用>（例：K3-6B7-1F-6DN-Q2）
  // 文字は読み違えにくい32文字（I・L・O・U を使わない）。入力では O→0、I/L→1 に直す。
  // 確かめ用の文字は打ち間違いを見つけるためのもので、偽造は防げない（正本はケンさんの端末）。
  const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const EPOCH = Date.UTC(2020, 0, 1);
  const toDays = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - EPOCH) / 86400000);
  const fromDays = n => new Date(EPOCH + n * 86400000).toISOString().slice(0, 10);
  function b32(n, len) { let s = ''; for (let i = 0; i < len; i++) { s = B32[n % 32] + s; n = Math.floor(n / 32); } return s; }
  function unb32(s) { let n = 0; for (const c of s) { const v = B32.indexOf(c); if (v < 0) return -1; n = n * 32 + v; } return n; }
  // 項目の版（L.VERSION）ごとに確かめ用の文字が変わる。版1は最初の形のまま（前に出したコードもそのまま読める）
  function checksum(body, ver) { let a = 7 + ((ver || L.VERSION) - 1) * 13, b = 3; for (const c of body) { a = (a * 31 + c.charCodeAt(0)) % 1021; b = (b + a) % 1021; } return b32((a * 1021 + b) % 1024, 2); }

  function encodeCard(s, issued, ver) {
    issued = issued || today();
    const step = L.stepFrom(s.level);
    let mask = 0;
    if (step) step.items.forEach((it, i) => { if (s.passed[it.id]) mask |= 1 << i; });
    if (s.evalOk) mask |= 1 << 7; if (s.testOk) mask |= 1 << 8;
    const body = 'K' + s.level + '-' + b32(toDays(s.since), 3) + '-' + b32(mask, 2) + '-' + b32(toDays(issued), 3);
    return body + '-' + checksum(body, ver);
  }

  // 失敗したときは Error('card-format' | 'card-check' | 'card-old' | 'card-range') を投げる
  // card-old：項目の版が変わる前に出したコード。新しいコードをもらう
  function decodeCard(code, ver) {
    ver = ver || L.VERSION;
    const c = String(code || '').toUpperCase().replace(/[\s_]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[–—]/g, '-');
    const m = /^K([1-5])-?([0-9A-Z]{3})-?([0-9A-Z]{2})-?([0-9A-Z]{3})-?([0-9A-Z]{2})$/.exec(c);
    if (!m) throw new Error('card-format');
    const body = 'K' + m[1] + '-' + m[2] + '-' + m[3] + '-' + m[4];
    if (checksum(body, ver) !== m[5]) {
      for (let v = 1; v < ver; v++) if (checksum(body, v) === m[5]) throw new Error('card-old');
      throw new Error('card-check');
    }
    const level = Number(m[1]), sinceN = unb32(m[2]), mask = unb32(m[3]), issuedN = unb32(m[4]);
    if (sinceN < 0 || mask < 0 || issuedN < 0 || sinceN > issuedN || mask >= 512) throw new Error('card-range');
    const step = L.stepFrom(level), issued = fromDays(issuedN);
    if (step && (mask & 0x7f) >> step.items.length) throw new Error('card-range');
    if (!step && (mask & 0x7f)) throw new Error('card-range');
    const s = newStaff({ name: '', level, since: fromDays(sinceN) });
    if (step) step.items.forEach((it, i) => { if (mask & (1 << i)) s.passed[it.id] = issued; });
    s.evalOk = !!(mask & (1 << 7)); s.testOk = !!(mask & (1 << 8));
    return { staff: s, issued, code: body + '-' + m[5] };
  }

  // バックアップを促すか：変更があって、前のバックアップから14日以上（または一度も無い）
  function backupDue(st, asOf) {
    asOf = asOf || today();
    if (!st || !st.staff.length || !st.changedAt) return false;
    if (!st.lastBackup) return true;
    return st.changedAt > st.lastBackup && toDays(asOf) - toDays(st.lastBackup) >= 14;
  }

  // Excel 書き出し用の表（xlsx.js の writeXlsx にそのまま渡す）
  function exportSheets(st, lang, t) {
    const li = Math.max(0, ['ja', 'en', 'vi'].indexOf(lang));
    const tx = a => a[li] || a[0];
    const ladderRows = [[{ v: t('x.ladderTitle'), s: 'title' }], [],
      [t('x.level'), t('x.role'), t('x.guide'), t('x.duties'), t('x.resp'), t('x.commission'), t('x.toNext'), t('x.months'), t('x.test')].map(v => ({ v, s: 'head' }))];
    for (const lv of L.LEVELS) {
      const step = L.stepFrom(lv.level);
      ladderRows.push([lv.level, tx(lv.name), tx(lv.guide), lv.duties.map(tx).join(' / '), lv.resp.map(tx).join(' / '), lv.commission ? tx(L.COMMISSION) : '',
        step ? step.items.map(i => tx(i.t)).join(' / ') : '', step ? step.months : '', step ? tx(step.test) : '']);
    }
    ladderRows.push([]); for (const c of L.COMMON) ladderRows.push([{ v: '・' + tx(c), s: 'note' }]);
    ladderRows.push([{ v: tx(L.NO_SALES_TARGET), s: 'note' }]);
    ladderRows.push([], [{ v: t('ladder.basics'), s: 'head' }]); for (const b of L.BASICS) ladderRows.push([{ v: tx(b[0]) + '：' + tx(b[1]), s: 'note' }]);
    ladderRows.push([], [{ v: t('ladder.rules'), s: 'head' }]); for (const b of L.RULES) ladderRows.push([{ v: tx(b[0]) + '：' + tx(b[1]), s: 'note' }]);

    const items = L.allItems();
    const head = [t('x.name'), t('x.role'), t('x.payStep'), t('x.since'), t('x.evalOk'), t('x.testOk')].concat(items.map(i => tx(i.t)));
    const checkRows = [[{ v: t('x.checkTitle', { d: today() }), s: 'title' }], [], head.map(v => ({ v, s: 'head' }))];
    for (const s of st.staff) {
      checkRows.push([s.name, s.level + ' ' + tx(L.level(s.level).name), s.payStep === null ? '' : s.payStep, { v: s.since, s: 'date' }, s.evalOk ? '✓' : '', s.testOk ? '✓' : '']
        .concat(items.map(i => s.passed[i.id] ? { v: s.passed[i.id], s: 'date' } : '')));
    }
    // 半期評価：1人1期で1行。ケンさんの点・平均・受験できるか（根拠と面談記録は長いので、1列ずつまとめる）
    const RI = L.REVIEW_ITEMS;
    const rvHead = [t('x.name'), t('rv.periodCol'), t('x.level')].concat(RI.map(it => tx(it.name)), [t('rv.kenAvg'), t('rv.selfAvg'), t('rv.examCol'), t('rv.payCol')], L.REVIEW_RECORDS.map(x => tx(x.name)), [t('rv.tasks'), t('rv.whyCol'), t('rv.note')]);
    const rvRows = [[{ v: t('x.reviewTitle', { d: today() }), s: 'title' }], [], rvHead.map(v => ({ v, s: 'head' }))];
    for (const s of st.staff) for (const r of s.reviews || []) {
      const res = reviewResult(r);
      rvRows.push([s.name, periodLabel(r.period, t), r.level + ' ' + tx(L.level(r.level).name)]
        .concat(RI.map(it => r.items[it.id].ken === null ? '' : r.items[it.id].ken),
          [res.ken === null ? '' : res.ken, res.self === null ? '' : res.self, res.examOk ? '✓' : '', r.applied ? r.applied.from + ' → ' + r.applied.to : ''], L.REVIEW_RECORDS.map(x => r.rec && r.rec[x.id] !== null ? r.rec[x.id] : ''), [r.tasks,
            RI.filter(it => r.items[it.id].why).map(it => tx(it.name) + '：' + r.items[it.id].why).join(' / '), r.note]));
    }
    return [
      { name: t('x.ladderSheet'), rows: ladderRows, widths: [6, 20, 16, 60, 40, 26, 60, 8, 22], freeze: { row: 3 } },
      { name: t('x.checkSheet'), rows: checkRows, widths: [18, 22, 8, 12, 10, 10].concat(items.map(() => 14)), freeze: { row: 3, col: 1 } },
      { name: t('x.reviewSheet'), rows: rvRows, widths: [18, 14, 20].concat(RI.map(() => 10), [10, 10, 10, 10], L.REVIEW_RECORDS.map(() => 14), [40, 60, 60]), freeze: { row: 3, col: 1 } }
    ];
  }

  const MODE_KEY = 'ken-salon-roles-mode', CARD_KEY = 'ken-salon-roles-card';
  // デモ用：架空のスタッフ5人（段1〜5。合格の進み方をばらばらにして、全部の画面の形が見えるように）。保存はしない
  function demoState(base) {
    const b = base || today();
    const ago = n => { const d = new Date(b + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 10); };
    const mk = (id, level, months, passed, flags) => {
      const s = newStaff({ id, name: 'Demo ' + id.slice(-1).toUpperCase(), level, since: ago(months) });
      passed.forEach(([item, m]) => setPassed(s, item, true, ago(m)));
      return Object.assign(s, flags || {});
    };
    const staff = [
      mk('demo-a', 1, 3, [['s1-shampoo', 1]]),
      mk('demo-b', 2, 7, [['s2-check', 4], ['s2-treatment', 3], ['s2-mix', 2], ['s2-product', 1]], { evalOk: true, testOk: true, payStep: 2 }),
      mk('demo-c', 3, 5, [['s3-color', 2], ['s3-homecare', 1]], { payStep: 1 }),
      mk('demo-d', 4, 14, [['s4-counsel', 6], ['s4-cut', 4], ['s4-colordesign', 3], ['s4-bleach', 2], ['s4-perm', 1]], { evalOk: true, payStep: 4 }),
      mk('demo-e', 5, 30, [], { payStep: 5 })
    ];
    // 評価シートの見本：B は受験できる点、C は途中まで（前の期）
    const fill = (s, period, ken, self, why) => {
      const r = reviewFor(s, period, true);
      L.REVIEW_ITEMS.forEach((it, i) => { r.items[it.id].ken = ken[i]; r.items[it.id].self = self[i]; r.items[it.id].why = why[i] || ''; });
      r.date = b; return r;
    };
    const p = periodOf(b);
    fill(staff[1], p, [4, 4, 3, 4, 3], [3, 4, 3, 3, 3], ['Treatment OK', '', 'Product talk: practice']).tasks = 'Shampoo, treatment';
    fill(staff[2], prevPeriod(p), [3, 3, 3, null, 2], [4, 3, 3, null, 3], ['', '', '', '', 'Late twice']);
    // E（等級5）：点とは別の記録の見本
    Object.assign(fill(staff[4], p, [4, 4, 4, 4, 3], [4, 4, 4, 3, 3], []).rec, { retail: 2400000, requests: 18, repeats: 25, own: 36000000 });
    return { v: 1, staff };
  }

  const api = { KEY, LANG_KEY, MODE_KEY, CARD_KEY, today, emptyState, clone, newStaff, normalize, monthsBetween, progress, setPassed, promote, lastPromotion, undoPromote, encodeCard, decodeCard, backupDue, exportSheets, demoState,
    periodOf, prevPeriod, periodLabel, newReview, cleanReview, reviewFor, setReview, reviewResult, payPlan, applyPayStep, undoPayStep, setPayStep };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.HR = root.HR || {}).model = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
