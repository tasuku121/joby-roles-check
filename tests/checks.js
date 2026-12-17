/* テスト本体。ブラウザ（tests/run.html）でも Node（node tests/run-node.js）でも同じものを動かす。
 * ctx = { HR: { ladder, model, i18n, vault, lockbox, xlsx }, mustCompare: 真なら hr-eval と必ず比べる, src: { 'js/app.js': 本文, ... }, hrEval: { 'vault.js': 本文, 'xlsx.js': 本文 } } */
(function (root) {
  'use strict';
  function checks(ctx) {
    const { ladder: L, model: M, i18n: I, vault: V, xlsx: X } = ctx.HR;
    const T = [];
    const test = (name, fn) => T.push({ name, fn });
    const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' 期待 ' + JSON.stringify(b) + ' 実際 ' + JSON.stringify(a)); };
    const ok = (c, m) => { if (!c) throw new Error(m || 'false'); };
    const full3 = a => Array.isArray(a) && a.length === 3 && a.every(s => typeof s === 'string' && s.trim());

    // 1. 役職の階段：決めた形（5段・店長なし・歩合は段3から）
    test('役職は5段で、店長の段は無い', () => {
      eq(L.LEVELS.map(l => l.level), [1, 2, 3, 4, 5]);
      eq(L.LEVELS.map(l => l.name[0]), ['トレーニー', 'ジュニアアシスタント', 'アシスタント', 'ジュニアスタイリスト', 'スタイリスト']);
      ok(!JSON.stringify(L).includes('店長'), '店長が残っている');
    });
    test('店販の歩合は段3アシスタントから。率や金額は書かない', () => {
      eq(L.LEVELS.map(l => l.commission), [false, false, true, true, true]);
      ok(!/\d+\s*%|\d{4,}/.test(JSON.stringify(L.COMMISSION)), '率か金額が入っている');
    });
    test('上がる条件：期間の目安と項目と試験', () => {
      eq(L.STEPS.map(s => s.from), [1, 2, 3, 4]);
      eq(L.STEPS.map(s => s.months), [6, 6, 12, 12]);
      for (const s of L.STEPS) ok(s.items.length >= 3 && full3(s.test), 'step ' + s.from);
      const ids = L.allItems().map(i => i.id); eq(new Set(ids).size, ids.length, '項目のIDが重複');
      ok(L.STEPS[1].items.some(i => i.id === 's2-product') && L.STEPS[2].items.some(i => i.id === 's3-propose'), '商品の説明・提案が条件に無い');
      ok(full3(L.NO_SALES_TARGET), '売上は条件にしない旨');
    });
    test('役職の言葉は全部3言語ある', () => {
      for (const l of L.LEVELS) { ok(full3(l.name) && full3(l.guide), 'level ' + l.level); l.duties.forEach(d => ok(full3(d), JSON.stringify(d))); if (l.note) ok(full3(l.note)); }
      for (const i of L.allItems()) ok(full3(i.t), i.id);
      L.COMMON.forEach(c => ok(full3(c))); ok(full3(L.COMMISSION));
    });

    // 2. 画面の言葉：3言語そろっている・使っている言葉が辞書にある
    test('画面の言葉は全部3言語ある', () => { for (const k of Object.keys(I.D)) ok(full3(I.D[k]), k); eq(I.LANGS, ['ja', 'en', 'vi']); });
    test('app.js・model.js で使っている言葉が辞書にある', () => {
      const used = new Set();
      for (const f of ['js/app.js', 'js/model.js']) for (const m of ctx.src[f].matchAll(/\bt\('([\w.-]+)'/g)) used.add(m[1]);
      ['rec.who.ken', 'rec.who.help', 'pwerr.too-short', 'pwerr.need-letter-digit', 'pwerr.mismatch', 'err.card-format', 'err.card-check', 'err.card-range', 'err.card-old'].forEach(k => used.add(k));
      const missing = [...used].filter(k => !k.endsWith('.') && !I.D[k]); eq(missing, [], '辞書に無い');
      ok(used.size > 60, '拾えた数が少なすぎる ' + used.size);
    });
    test('差し込み {x} が3言語で同じ', () => {
      for (const k of Object.keys(I.D)) { const v = I.D[k].map(s => (s.match(/\{\w+\}/g) || []).sort().join()); ok(v[0] === v[1] && v[1] === v[2], k); }
    });

    // 3. 計算
    test('期間の月数（満）', () => {
      eq(M.monthsBetween('2026-06-07', '2026-12-07'), 6);
      eq(M.monthsBetween('2026-06-08', '2026-12-07'), 5);
      eq(M.monthsBetween('2025-12-31', '2026-12-30'), 11);
      eq(M.monthsBetween('2027-01-01', '2026-12-07'), 0);
    });
    test('残っていること → そろえば上げられる → 次の段へ', () => {
      const s = M.newStaff({ name: 'Staff A', level: 2, since: '2026-09-01' });
      let p = M.progress(s, '2026-12-07');
      eq([p.next, p.total, p.passedCount, p.monthsLeft, p.ready], [3, 4, 0, 3, false]);
      for (const it of L.stepFrom(2).items) M.setPassed(s, it.id, true, '2026-12-07');
      s.evalOk = true; p = M.progress(s, '2026-12-07'); eq([p.skillsOk, p.ready], [true, false], '試験の前');
      ok(!M.promote(s, '2026-12-07'), 'そろう前に上がった');
      s.testOk = true; p = M.progress(s, '2026-12-07'); eq([p.ready, p.timeOk], [true, false], '期間の前でも試験とケンさんの判断で上がれる');
      ok(M.promote(s, '2026-12-07'));
      eq([s.level, s.since, s.evalOk, s.testOk, s.history], [3, '2026-12-07', false, false, [{ level: 2, date: '2026-12-07', since: '2026-09-01', evalOk: true, testOk: true, payStep: null }]]);
      eq(M.progress(s, '2026-12-07').passedCount, 0, '次の段の項目は0から');
    });
    test('上げたのを取り消すと、上げる前に戻る（7日以内・その後に直していないときだけ）', () => {
      const mk = () => { const s = M.newStaff({ name: 'Staff G', level: 1, since: '2026-05-01' }); for (const it of L.stepFrom(1).items) M.setPassed(s, it.id, true, '2026-12-01'); s.evalOk = s.testOk = true; ok(M.promote(s, '2026-12-07')); return s; };
      let s = mk();
      ok(M.lastPromotion(s, '2026-12-14'), '7日目'); ok(!M.lastPromotion(s, '2026-12-15'), '8日目');
      ok(M.undoPromote(s, '2026-12-08'));
      eq([s.level, s.since, s.evalOk, s.testOk, s.history.length, M.progress(s, '2026-12-08').ready], [1, '2026-05-01', true, true, 0, true]);
      ok(!M.undoPromote(s, '2026-12-08'), '2回は戻せない');
      s = mk(); s.since = '2026-12-10'; ok(!M.lastPromotion(s, '2026-12-10'), '日付を直した後は取り消さない');
      s = mk(); s.level = 4; ok(!M.lastPromotion(s, '2026-12-08'), '段を直した後は取り消さない');
      const n = M.normalize({ staff: [mk()] }); ok(M.undoPromote(n.staff[0], '2026-12-08'), '保存して読み直しても取り消せる');
    });
    test('いちばん上の段は、それ以上上がらない', () => {
      const s = M.newStaff({ name: 'Staff B', level: 5 }); ok(M.progress(s).top); ok(!M.promote(s));
      eq(M.newStaff({ name: 'x', level: 9 }).level, 5); eq(M.newStaff({ name: 'x', level: 0 }).level, 1);
    });
    test('壊れたデータでも読み込める', () => {
      eq(M.normalize(null), { v: 1, staff: [] });
      const n = M.normalize({ staff: [null, { name: ' Staff C ', level: '3', since: 'x', passed: { 's3-color': '2026-12-01', bad: 'zzz' }, evalOk: 1, history: [{ level: 2, date: '2026-01-01' }, 5] }] });
      eq(n.staff.length, 1); eq([n.staff[0].name, n.staff[0].level, n.staff[0].passed, n.staff[0].evalOk, n.staff[0].history.length], ['Staff C', 3, { 's3-color': '2026-12-01' }, true, 1]);
    });

    // 3b. 本人コード（ケンさんの端末 → スタッフのスマホ）
    test('本人コード：作って読むと、同じ進み具合になる', () => {
      for (let lv = 1; lv <= 5; lv++) {
        const s = M.newStaff({ name: 'Staff E', level: lv, since: '2026-03-15' });
        const step = L.stepFrom(lv);
        if (step) step.items.forEach((it, i) => { if (i % 2 === 0) M.setPassed(s, it.id, true, '2026-12-01'); });
        s.evalOk = lv % 2 === 1; s.testOk = lv === 3;
        const code = M.encodeCard(s, '2026-12-07');
        ok(/^K[1-5]-[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{2}-[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{2}$/.test(code), code);
        const c = M.decodeCard(code);
        eq([c.staff.level, c.staff.since, c.issued, c.staff.evalOk, c.staff.testOk, Object.keys(c.staff.passed).sort()],
          [lv, '2026-03-15', '2026-12-07', s.evalOk, s.testOk, Object.keys(s.passed).sort()], 'lv' + lv);
        const a = M.progress(s, '2026-12-07'), b = M.progress(c.staff, '2026-12-07');
        eq([a.top, a.passedCount, a.monthsLeft, a.ready], [b.top, b.passedCount, b.monthsLeft, b.ready]);
      }
    });
    test('本人コード：名前が入らない・打ち間違いを見つける・読み違えやすい文字を直す', () => {
      const s = M.newStaff({ name: 'Nguyễn Văn Bé', level: 2, since: '2026-06-01' }); M.setPassed(s, 's2-check', true);
      const code = M.encodeCard(s, '2026-12-07');
      ok(!/Nguy|Bé|NGUY/i.test(code)); eq(M.decodeCard(code).staff.name, '');
      eq(M.decodeCard(' ' + code.toLowerCase().replace(/-/g, ' - ') + ' ').code, code, '小文字・空白');
      eq(M.decodeCard(code.replace(/-/g, '')).code, code, 'ハイフンなし');
      const swap = code.replace(/0/g, 'O').replace(/1/g, 'I'); eq(M.decodeCard(swap).code, code, 'O と I');
      let caught = 0;
      for (let i = 1; i < code.length; i++) {
        if (code[i] === '-') continue;
        for (const ch of '0123456789ABCDEFGHJKMNPQRSTVWXYZ') {
          if (ch === code[i]) continue;
          const bad = code.slice(0, i) + ch + code.slice(i + 1);
          try { M.decodeCard(bad); } catch (e) { caught++; continue; }
        }
      }
      const total = code.replace(/-/g, '').length - 1;
      ok(caught / (total * 31) > 0.98, '1文字の打ち間違いを見逃しすぎ ' + caught + '/' + total * 31);
      for (const bad of ['', 'K9-000-00-000-00', 'hello', 'K3-6B7-1F']) { let e = null; try { M.decodeCard(bad); } catch (x) { e = x.message; } ok(/^card-/.test(e || ''), bad); }
    });
    test('本人コード：前に出したコードが今も読める（版1のまま）', () => {
      eq(L.VERSION, 1);
      const c = M.decodeCard('K3-26B-05-2F4-21'); // 2026-12-07 の画面確認で出たコード
      eq([c.staff.level, c.staff.since, c.issued, Object.keys(c.staff.passed).sort()], [3, '2026-03-01', '2026-12-07', ['s3-color', 's3-iron']]);
    });
    test('本人コード：項目の版が変わると、古いコードを「古い」と見分ける', () => {
      const s = M.newStaff({ name: 'x', level: 2, since: '2026-06-01' }); M.setPassed(s, 's2-mix', true);
      const v1 = M.encodeCard(s, '2026-12-07', 1), v2 = M.encodeCard(s, '2026-12-07', 2);
      ok(v1 !== v2, '版で確かめ用の文字が変わらない');
      let e = null; try { M.decodeCard(v1, 2); } catch (x) { e = x.message; } eq(e, 'card-old');
      eq(M.decodeCard(v2, 2).staff.level, 2);
      e = null; try { M.decodeCard(v2, 1); } catch (x) { e = x.message; } eq(e, 'card-check', '新しい版のコードを古い版で読んだとき');
    });
    test('項目を変えたら版を上げる（今の項目の並びは版1のもの）', () => {
      const now = L.STEPS.map(s => s.from + ':' + s.items.map(i => i.id).join(',')).join('|');
      const V1 = '1:s1-shampoo,s1-rinse,s1-blow|2:s2-check,s2-treatment,s2-mix,s2-product|3:s3-color,s3-perm,s3-iron,s3-homecare,s3-propose|4:s4-counsel,s4-cut,s4-colordesign,s4-bleach,s4-perm,s4-straight,s4-complaint';
      ok(L.VERSION > 1 || now === V1, '項目を変えたのに VERSION が 1 のまま。ladder.js の VERSION を上げ、ここに新しい並びを足す');
      for (const s of L.STEPS) ok(s.items.length <= 7, '1つの段の項目は7つまで（本人コードの印の数）');
    });
    test('バックアップの催促：変更があり、14日以上たったとき', () => {
      const st = { v: 1, staff: [M.newStaff({ name: 'x' })] };
      ok(!M.backupDue(st, '2026-12-07'), '変更なし');
      st.changedAt = '2026-12-07'; ok(M.backupDue(st, '2026-12-07'), '一度も無い');
      st.lastBackup = '2026-12-07'; ok(!M.backupDue(st, '2026-12-30'), '変更がバックアップより後でない');
      st.changedAt = '2026-12-10'; ok(!M.backupDue(st, '2026-12-20'), '13日'); ok(M.backupDue(st, '2026-12-21'), '14日');
      eq(M.normalize(st).lastBackup, '2026-12-07'); eq(M.normalize(st).changedAt, '2026-12-10');
    });

    // 4. 暗号化（hr-eval の vault.js をそのまま使う）
    test('パスワードを変えると、新しいパスワードだけで開ける', async () => {
      const st = { v: 1, staff: [M.newStaff({ name: 'Staff F' })] };
      const oldEnv = await V.seal(st, await V.createKeyring('OldPass2026x', 1000));
      const newEnv = await V.seal((await V.open(oldEnv, 'OldPass2026x')).obj, await V.createKeyring('NewPass2026y', 1000));
      eq((await V.open(newEnv, 'NewPass2026y')).obj, st);
      let bad = false; try { await V.open(newEnv, 'OldPass2026x'); } catch (e) { bad = true; } ok(bad, '古いパスワードで開いた');
      eq((await V.open(oldEnv, 'OldPass2026x')).obj, st, '古いバックアップは古いパスワードで開く');
    });
    test('保存データは暗号化され、名前が平文で残らない', async () => {
      const st = { v: 1, staff: [M.newStaff({ name: 'Nguyễn Thị Mẫu', level: 3 })] };
      const ring = await V.createKeyring('Sample2026pass', 1000);
      const env = await V.seal(st, ring); ok(V.isSealed(env));
      ok(!JSON.stringify(env).includes('Nguy') && !JSON.stringify(env).includes('Mẫu'), '名前が見える');
      eq((await V.open(env, 'Sample2026pass')).obj, st);
      let bad = false; try { await V.open(env, 'Sample2026pasS'); } catch (e) { bad = true; } ok(bad, '違うパスワードで開いた');
      ok(V.ITERATIONS >= 600000, '強度が下がっている');
    });

    // 4b. 回復コード（js/lockbox.js）。パスワードの鍵づくりは、テストを速くするため1000回にする
    const LB = ctx.HR.lockbox;
    const fails = async fn => { try { await fn(); return false; } catch (e) { return true; } };
    test('パスワードを忘れても、回復コードで開ける（あなた用・支援する人用）', async () => {
      const st = { v: 1, staff: [M.newStaff({ name: 'Nguyễn Thị Mẫu', level: 2 })] };
      const c = await LB.create('Pass2026abc', st, 1000);
      let r1 = await LB.setCode(c.box, c.sess, 'ken', '2026-12-07');
      const r2 = await LB.setCode(r1.box, c.sess, 'help', '2026-12-07'); const box = r2.box;
      ok(/^([0-9A-HJKMNP-TV-Z]{4}-){4}[0-9A-HJKMNP-TV-Z]{4}$/.test(r1.code), '形 ' + r1.code);
      ok(r1.code !== r2.code, '2つのコードが同じ');
      const a = await LB.openWithCode(box, r1.code); eq([a.obj, a.slot], [st, 'ken']);
      const typed = r2.code.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l');
      const b = await LB.openWithCode(box, typed); eq([b.obj, b.slot], [st, 'help'], '打ち込みのゆれ');
      eq((await LB.openWithPassword(box, 'Pass2026abc')).obj, st);
      ok(await fails(() => LB.openWithCode(box, LB.newCode())), '違うコードで開いた');
      ok(await fails(() => LB.openWithCode(box, 'ABC')), '短いコードで開いた');
      ok(await fails(() => LB.openWithPassword(box, r1.code)), 'コードがパスワードとして通った');
      const json = JSON.stringify(box);
      for (const x of [r1.code, LB.cleanCode(r1.code), LB.cleanCode(r2.code), 'Nguy', 'Pass2026abc', c.sess.m]) ok(!json.includes(x), '保存データに見えている：' + x.slice(0, 6));
      eq(box.codes, { ken: '2026-12-07', help: '2026-12-07' });
    });
    test('パスワードを変えても回復コードは使える・作り直すと前のコードは使えない・消せる', async () => {
      const st = { v: 1, staff: [M.newStaff({ name: 'Staff G' })] };
      const c = await LB.create('Pass2026abc', st, 1000);
      const k1 = await LB.setCode(c.box, c.sess, 'ken'), h1 = await LB.setCode(k1.box, c.sess, 'help');
      let box = await LB.setPassword(h1.box, c.sess, 'New2026pass', 1000);
      ok(await fails(() => LB.openWithPassword(box, 'Pass2026abc')), '古いパスワードで開いた');
      ok(await LB.checkPassword(box, 'New2026pass') && !(await LB.checkPassword(box, 'Pass2026abc')), 'checkPassword');
      eq((await LB.openWithCode(box, k1.code)).obj, st, 'パスワードを変えたら回復コードが使えない');
      const k2 = await LB.setCode(box, c.sess, 'ken'); box = k2.box;
      ok(await fails(() => LB.openWithCode(box, k1.code)), '作り直した前のコードで開いた');
      eq((await LB.openWithCode(box, k2.code)).slot, 'ken');
      box = LB.dropCode(box, 'help');
      ok(!LB.hasCode(box, 'help') && LB.hasCode(box, 'ken'), 'hasCode');
      ok(await fails(() => LB.openWithCode(box, h1.code)), '消したコードで開いた');
      st.staff[0].level = 3; box = await LB.reseal(box, c.sess, st);
      eq((await LB.openWithCode(box, k2.code)).obj.staff[0].level, 3, '保存し直した中身');
      ok(LB.isBox(box) && !LB.isLegacy(box));
    });
    test('デモ：架空の5人で全部の形が見える・保存しない', () => {
      const d = M.demoState('2026-12-07');
      eq(d.staff.map(s => s.level), [1, 2, 3, 4, 5]);
      ok(d.staff.every(s => /^Demo [A-E]$/.test(s.name)), '名前は架空');
      const ps = d.staff.map(s => M.progress(s, '2026-12-07'));
      ok(ps[1].ready && !ps[0].ready && ps[4].top, '上げられる人・まだの人・いちばん上');
      eq(M.normalize(d), d, 'normalize で形が変わる');
      const a = ctx.src['js/app.js'];
      ok(/function startDemo\(\) \{[\s\S]{0,120}sec\.ring = null; sec\.m = null;/.test(a), 'デモの前に鍵を外していない');
      ok(/if \(!sec\.ring \|\| !st\) return;/.test(a), '鍵が無いときに保存してしまう');
      ok(!/startDemo[^}]*setMode\(/.test(a), 'デモを使い方として保存している');
    });
    test('前の形（パスワードだけで暗号化）のデータも開ける', async () => {
      const st = { v: 1, staff: [M.newStaff({ name: 'Staff H' })] };
      const old = await V.seal(st, await V.createKeyring('Old2026pass', 1000));
      ok(LB.isLegacy(old) && !LB.isBox(old));
      const r = await LB.openWithPassword(old, 'Old2026pass'); ok(r.legacy); eq(r.obj, st);
      ok(await LB.checkPassword(old, 'Old2026pass') && !(await LB.checkPassword(old, 'x')), 'checkPassword');
      ok(await fails(() => LB.openWithCode(old, LB.newCode())), '前の形にコードが通った');
    });
    test('画面：最初・前の形を開いたとき・回復コードで開いた後に、新しいコードを見せる', () => {
      const a = ctx.src['js/app.js'];
      ok(/B\.create\(p1, M\.emptyState\(\)\)[\s\S]{0,200}showNewCode\('ken'\)/.test(a), '最初のパスワードの後');
      ok(/r\.legacy\)[\s\S]{0,300}showNewCode\('ken'\)/.test(a), '前の形を開いた後');
      ok(/data-form="usecode"/.test(a) && /ui\.reset = \{ slot: r\.slot \}/.test(a), '回復コードで開く');
      ok(!/ls\.set\((?!M\.CARD_KEY)[^)]*code/i.test(a), '回復コードを保存している（本人コードは別）');
    });

    // 5. Excel 書き出し（hr-eval の xlsx.js をそのまま使う）
    test('Excel：役職の階段・チェック表・半期評価を書き出し、読み戻せる', async () => {
      const st = { v: 1, staff: [M.newStaff({ name: 'Staff D', level: 1, since: '2026-06-01' })] };
      M.setPassed(st.staff[0], 's1-shampoo', true, '2026-12-01');
      const r = M.reviewFor(st.staff[0], '2026-2', true);
      ['tech', 'service', 'attitude'].forEach(k => M.setReview(r, k, 'ken', '4'));
      M.setReview(r, 'tech', 'why', 'Rinse OK');
      for (const lang of I.LANGS) {
        const bytes = X.writeXlsx(M.exportSheets(st, lang, (k, v) => I.t(lang, k, v)));
        eq([bytes[0], bytes[1]], [0x50, 0x4b], 'ZIP でない');
        const book = await X.readXlsx(bytes); const names = Object.keys(book);
        eq(names.length, 3, lang);
        const flat = JSON.stringify(book);
        ok(flat.includes(L.LEVELS[4].name[I.LANGS.indexOf(lang)]), lang + ' 役職名');
        ok(flat.includes('Staff D'), lang + ' 名前');
        ok(flat.includes('Rinse OK') && flat.includes(L.REVIEW_ITEMS[2].name[I.LANGS.indexOf(lang)]), lang + ' 評価');
      }
    });

    // 5b. 半期の評価シート（スプレッドシート「個人評価」案12 と同じ決まり）
    test('評価シート：3項目（技術面・サービス・勤務姿勢）・見るポイント・言葉が3言語ある', () => {
      eq(L.REVIEW_ITEMS.map(i => i.id), ['tech', 'service', 'attitude']);
      for (const it of L.REVIEW_ITEMS) { ok(full3(it.name) && it.point.length && it.point.every(full3), it.id); for (const e of it.extra || []) ok(full3(e.t) && e.from >= 1, it.id); }
      eq(L.REVIEW_SCALE.map(x => x.n), [5, 4, 3, 2, 1]); L.REVIEW_SCALE.forEach(x => ok(full3(x.t))); ok(full3(L.REVIEW_BASICS));
      const ex = id => L.REVIEW_ITEMS.find(i => i.id === id).extra;
      ok(ex('service')[0].from === 3 && ex('service')[0].t[0].includes('商品'), '等級3以上は商品の説明・提案も見る');
      ok(ex('attitude').some(e => e.from === 3 && e.t[0].includes('手本')) && ex('attitude').some(e => e.from === 4 && e.t[0].includes('練習')), '後輩の手本（3〜）・指導（4〜）');
      ok(L.REVIEW_ITEMS[0].point.some(p => p[0].includes('安全')) && L.REVIEW_ITEMS[2].point.some(p => p[0].includes('全員の基本')), '安全は技術面・全員の基本は勤務姿勢');
      ok(/r\.level >= e\.from/.test(ctx.src['js/app.js']), '画面：等級で足して見せる');
    });
    test('評価シート：平均は3項目すべてで小数1桁・受験の条件・昇給の段階', () => {
      const r = M.newReview('2026-2', 3); const set = (v, who) => L.REVIEW_ITEMS.forEach((it, i) => M.setReview(r, it.id, who || 'ken', v[i] === null ? '' : String(v[i])));
      set([4, 4, null]); let x = M.reviewResult(r); eq([x.ken, x.kenCount, x.examOk, x.raise], [null, 2, false, null], '2項目では出さない');
      set([4, 4, 3]); x = M.reviewResult(r); eq([x.ken, x.examOk, x.raise], [3.7, true, 1], '3.7・全部3以上で受けられる');
      set([4, 3, 3]); x = M.reviewResult(r); eq([x.ken, x.examOk, x.raise], [3.3, false, 1], '3.3では受けられない');
      set([5, 5, 2]); x = M.reviewResult(r); eq([x.ken, x.examOk, x.raise], [4, false, 2], '2点があると受けられない');
      set([3, 3, 2]); x = M.reviewResult(r); eq([x.ken, x.raise], [2.7, 0]);
      set([4, 4, 4]); x = M.reviewResult(r); eq([x.ken, x.examOk, x.raise], [4, true, 2]);
      set([1, 1, null], 'self'); x = M.reviewResult(r); eq([x.self, x.ken], [null, 4], '本人の点はケンさんの点と別');
    });
    test('評価シート：おかしな値は入らない・壊れた記録も読み込める・期は1つずつ', () => {
      const r = M.newReview('2026-1', 2);
      ok(!M.setReview(r, 'bad', 'ken', '3') && !M.setReview(r, 'tech', 'x', '3'), '無い欄');
      ['0', '6', '3.5', 'a', ''].forEach(v => { M.setReview(r, 'tech', 'ken', v); eq(r.items.tech.ken, null, v); });
      M.setReview(r, 'note', null, 'x'.repeat(5000)); eq(r.note.length, 1500);
      eq([M.periodOf('2026-06-30'), M.periodOf('2026-07-01'), M.prevPeriod('2026-1'), M.prevPeriod('2026-2')], ['2026-1', '2026-2', '2025-2', '2026-1']);
      const n = M.normalize({ staff: [{ name: 'Staff R', level: 3, reviews: [{ period: '2026-2', items: { tech: { ken: 9, self: 3, why: 7 }, finish: { ken: 4 } } }, { period: '2026-2' }, { period: '2026-x' }, null, { period: '2025-2', tasks: 'T' }] }] });
      const rv = n.staff[0].reviews; eq(rv.map(x => x.period), ['2026-2', '2025-2'], '同じ期は1つ・新しい順');
      eq(rv[0].items.tech, { self: 3, ken: null, why: '7' }); eq(rv[0].items.attitude, { self: null, ken: null, why: '' }); ok(!('finish' in rv[0].items), '前の5項目の欄は残さない');
      const s = M.newStaff({ name: 'Staff S', level: 2 }); ok(M.reviewFor(s, '2026-2', false) === null && s.reviews.length === 0, '開いただけでは作らない');
      M.reviewFor(s, '2026-2', true); M.reviewFor(s, '2026-2', true); eq(s.reviews.length, 1);
    });
    test('評価シート：画面がある・入れるたびに保存・給与の金額は扱わない', () => {
      const a = ctx.src['js/app.js'];
      ok(/\['eval', 'tab\.eval', '★'\]/.test(a), 'ケンさんのタブ');
      ok(/M\.setReview\(r, el\.dataset\.rv, el\.dataset\.f, el\.value\)\) \{ save\(\);/.test(a), '入れたら保存');
      ok(/data-act="rvToCheck"/.test(a) && /act === 'rvToCheck' && s\) \{ s\.evalOk = true; save\(\);/.test(a), 'チェック表の半期評価へ');
      ok(!/salary|wage|lương\s*\d/i.test(a + ctx.src['js/model.js']), '給与の金額');
      const d = M.demoState('2026-12-07'); const b = M.reviewResult(d.staff[1].reviews[0]);
      ok(b.examOk && d.staff[2].reviews[0].period === '2026-1', 'デモの見本');
    });
    test('給与表の段階（号俸）：評価のあとの段階・上限5・2回上げない・取り消し・昇格で段階1', () => {
      eq(L.PAY_STEPS, 5);
      const s = M.newStaff({ name: 'Staff P', level: 2 }); eq(s.payStep, null, '初めは決めていない');
      const r = M.reviewFor(s, '2026-2', true); const set = v => L.REVIEW_ITEMS.forEach((it, i) => M.setReview(r, it.id, 'ken', String(v[i])));
      set([4, 4, 4, 4, 4]);
      let p = M.payPlan(s, r); eq([p.now, p.after], [null, null], '段階が無ければ出さない'); ok(!M.applyPayStep(s, r));
      M.setPayStep(s, '2'); p = M.payPlan(s, r); eq([p.now, p.after, p.raise], [2, 4, 2], '平均4.0で2段');
      set([3, 3, 3, 3, 4]); eq(M.payPlan(s, r).after, 3, '平均3.2で1段');
      set([2, 3, 3, 2, 3]); eq(M.payPlan(s, r).after, 2, '平均2.6で据え置き');
      set([5, 5, 5, 5, 5]); M.setPayStep(s, 4); eq(M.payPlan(s, r).after, 5, '段階5で止まる');
      ok(M.applyPayStep(s, r, '2026-12-20') && s.payStep === 5); eq(r.applied, { from: 4, to: 5, date: '2026-12-20' });
      ok(!M.applyPayStep(s, r), '同じ評価で2回上げない'); eq(s.payStep, 5);
      ok(M.undoPayStep(s, r) && s.payStep === 4 && !r.applied, '取り消し');
      M.applyPayStep(s, r); M.setPayStep(s, 3); ok(!M.undoPayStep(s, r), 'あとで直したら取り消せない');
      ['0', '6', '2.5', 'x', ''].forEach(v => { M.setPayStep(s, v); eq(s.payStep, null, v); });
      // 昇格すると段階1。取り消すと元の段階
      const q = M.newStaff({ name: 'Staff Q', level: 1, since: '2026-01-01', payStep: 5 });
      L.stepFrom(1).items.forEach(it => M.setPassed(q, it.id, true, '2026-06-01')); q.evalOk = q.testOk = true;
      ok(M.promote(q, '2026-12-01') && q.level === 2 && q.payStep === 1, '昇格で段階1');
      ok(M.undoPromote(q, '2026-12-02') && q.level === 1 && q.payStep === 5, '取り消すと元の段階');
      // 読み込み・Excel
      const n = M.normalize({ staff: [{ name: 'Staff N', level: 3, payStep: 9, reviews: [{ period: '2026-2', applied: { from: 2, to: 3, date: '2026-12-01' } }, { period: '2026-1', applied: { from: 0, to: 3, date: 'x' } }] }] });
      eq(n.staff[0].payStep, null); eq(n.staff[0].reviews[0].applied, { from: 2, to: 3, date: '2026-12-01' }); ok(!n.staff[0].reviews[1].applied, '壊れた記録は落とす');
      const a = ctx.src['js/app.js'];
      ok(/data-paystep/.test(a) && /data-act="rvPay"/.test(a) && /M\.applyPayStep\(s, r\)/.test(a), '画面');
      ok(!('payStep' in M.decodeCard(M.encodeCard(q)).staff) || M.decodeCard(M.encodeCard(q)).staff.payStep === null, '本人コードに段階を入れない');
      const d = M.demoState('2026-12-07'); eq(M.payPlan(d.staff[1], d.staff[1].reviews[0]).after, 3, 'デモB：段階2→3');
    });
    test('技術の基準：チェック表の全項目に「できる」の基準と安全の決まりが3言語である・画面で開ける', () => {
      for (const it of L.allItems()) {
        const cs = L.CRITERIA[it.id]; ok(Array.isArray(cs) && cs.length, '基準が無い：' + it.id);
        for (const c of cs) ok(full3(c.std) && full3(c.safe), it.id);
      }
      eq(Object.keys(L.CRITERIA).filter(k => !L.allItems().some(i => i.id === k)), ['l1-prep', 'l1-cape'], 'チェック表に無い項目は段1の2つだけ');
      for (const [id, name] of L.LEVELS[0].crit) { ok(full3(name), id); for (const c of L.CRITERIA[id]) ok(full3(c.std) && full3(c.safe), id); }
      ok(L.CRITERIA['s4-cut'][0].std[0].includes('ワンレングス') && L.CRITERIA['s2-mix'][0].safe[0].includes('手袋'), 'シートの文');
      const a = ctx.src['js/app.js'];
      ok(/\$\{critHtml\(it\.id\)\}<\/li>/.test(a), 'チェック表'); ok(/\$\{critHtml\(i\.id\)\}<\/li>/.test(a), '本人の画面（残っていること）');
      ok(/id="fPay"/.test(a) && /M\.setPayStep\(s, pay\)/.test(a) && /payText\(s\)/.test(a), '段階をスタッフの編集とチェック表に出す');
    });

    test('スプレッドシートの残り：責任・全員の基本・運用のルールが3言語で画面に出る', () => {
      for (const lv of L.LEVELS) { ok(Array.isArray(lv.resp) && lv.resp.length >= 2, '責任：' + lv.level); for (const d of lv.resp) ok(full3(d), '責任：' + lv.level); }
      eq(L.level(5).resp.length, 5, '等級5の責任は5つ');
      eq(L.BASICS.length, 10, '全員の基本は10項目（シートのとおり）');
      for (const b of L.BASICS) ok(full3(b[0]) && full3(b[1]), b[0][0]);
      eq(L.RULES.length, 9, '運用のルール9つ');
      for (const b of L.RULES) ok(full3(b[0]) && full3(b[1]), b[0][0]);
      ok(L.RULES.some(r => r[1][0].includes('［　］か月後')), '受け直しの期間は空けておく');
      const a = ctx.src['js/app.js'];
      ok(a.includes('respHtml(lv)') && a.includes('basicsHtml()') && a.includes('L.RULES.map') && a.includes('lv.crit'), '画面に出す');
      const sh = M.exportSheets(M.demoState('2026-12-07'), 'ja', (k, v) => k);
      ok(JSON.stringify(sh[0].rows).includes('器具と席の衛生') && JSON.stringify(sh[0].rows).includes('当番表どおり'), 'Excel の階段にも出る');
    });
    test('別の記録：店販の売上（等級3から）、指名・再来店・担当の売上（等級5）を点とは別に残す', () => {
      const r = M.newReview('2026-2', 5);
      eq(Object.keys(r.rec), ['retail', 'requests', 'repeats', 'own'], '項目');
      ok(M.setReview(r, 'rec', 'retail', '1.250.000'), '入る'); eq(r.rec.retail, 1250000, '区切りを取る');
      M.setReview(r, 'rec', 'requests', '12'); M.setReview(r, 'rec', 'own', '-5');
      eq(r.rec.requests, 12, '人数'); eq(r.rec.own, null, 'マイナスは入れない');
      ok(!M.setReview(r, 'rec', 'other', '1'), '知らない欄は入れない');
      const c = M.cleanReview(JSON.parse(JSON.stringify(r)));
      eq(c.rec.retail, 1250000, '保存して戻る'); eq(c.rec.requests, 12, '保存して戻る');
      eq(M.cleanReview({ period: '2026-1', level: 3, items: {} }).rec.retail, null, '古い記録にも欄ができる');
      eq(M.reviewResult(r).ken, M.reviewResult(M.newReview('2026-2', 5)).ken, '点の平均には入らない');
      eq(L.REVIEW_RECORDS.find(x => x.id === 'retail').from, 3, '店販は等級3から');
      ok(L.REVIEW_RECORDS.filter(x => x.id !== 'retail').every(x => x.from === 5), 'ほかは等級5');
      ok(/data-rv="rec"/.test(ctx.src['js/app.js']) && /r.level >= x.from/.test(ctx.src['js/app.js']), '画面：等級で出し分け');
    });

    // 6. 外へ送らない・リポジトリに名前と給与を入れない
    test('外へ通信するコードが無い・CSP で通信を止めている', () => {
      for (const f of ['js/app.js', 'js/model.js', 'js/ladder.js', 'js/i18n.js', 'js/vault.js', 'js/lockbox.js', 'sw.js', 'index.html']) {
        const s = ctx.src[f]; ok(s, f + ' が読めない');
        ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|navigator\.share/.test(f === 'sw.js' ? s.replace(/fetch\(e\.request(, \{ cache: 'no-cache' \})?\)/, '') : s), f + ' に通信');
        if (f !== 'js/vault.js') ok(!/https?:\/\//.test(s), f + ' に外部URL');
      }
      ok(/connect-src 'none'/.test(ctx.src['index.html']), 'CSP connect-src');
      ok(/url\.origin !== location\.origin\) return/.test(ctx.src['sw.js']), 'sw は同じ場所だけ');
    });
    test('オフライン用の一覧に、画面が読むファイルが全部入っている・最新を先に取る', () => {
      const sw = ctx.src['sw.js'], html = ctx.src['index.html'];
      const used = [...html.matchAll(/(?:src|href)="((?:js|css|icons)\/[^"]+)"/g)].map(m => m[1]).concat(['manifest.webmanifest']);
      for (const f of used) ok(sw.includes("'./" + f + "'"), 'sw.js に無い：' + f);
      ok(/fetch\(e\.request, \{ cache: 'no-cache' \}\)/.test(sw), 'ブラウザの一時保存を通さない');
    });
    test('自動ロック：画面に戻った瞬間と、さわった瞬間にも確かめる', () => {
      const a = ctx.src['js/app.js'];
      ok(/visibilitychange[\s\S]{0,120}lockIfIdle\(\)/.test(a), '画面に戻ったとき');
      ok(/addEventListener\('click', async e => \{\s*if \(lockIfIdle\(\)\) return;/.test(a), '押したとき');
      ok(/e\.preventDefault\(\); if \(lockIfIdle\(\)\) return;/.test(a), '送ったとき');
      ok(/navigator\.storage[\s\S]{0,200}persist\(\)/.test(a), 'データを消さないよう頼む');
    });
    test('リポジトリのファイルにスタッフの名前・給与が無い', () => {
      const all = ['js/app.js', 'js/model.js', 'js/ladder.js', 'js/i18n.js', 'index.html'].map(f => ctx.src[f]).join('\n');
      ok(!/Thảo|\bThao\b|タオ(?!ル)/.test(all), 'スタッフの名前');
      ok(!/VND|\d+\s*đồng|\d{1,3}[.,]\d{3}[.,]\d{3}/.test(all), '給与の金額');
    });
    test('ほかのサイトの枠の中では動かない（はめ込み防ぎ）', () => {
      ok(/if \(root\.top !== root\.self\) \{[^}]*return; \}/.test(ctx.src['js/app.js']), 'app.js の頭で止める');
      ok(/frame-src 'none'/.test(ctx.src['index.html']), 'CSP frame-src');
    });
    test('ブラウザの自動翻訳がかからない（役職名や条件を言い換えさせない）', () => {
      const h = ctx.src['index.html'];
      ok(/<html [^>]*translate="no"/.test(h), 'html translate="no"');
      ok(/<meta name="google" content="notranslate">/.test(h), 'meta notranslate');
    });
    // 公開用の保管庫には hr-eval が無い。そのときは比べずに通す（元のリポジトリでは必ず比べる）
    test('vault.js・xlsx.js は hr-eval と同じ中身（hr-eval がある所だけ）', () => {
      if (!ctx.hrEval) { ok(!ctx.mustCompare, 'hr-eval の部品が読めない'); return; }
      eq(ctx.src['js/vault.js'], ctx.hrEval['vault.js'], 'vault.js');
      eq(ctx.src['js/xlsx.js'], ctx.hrEval['xlsx.js'], 'xlsx.js');
    });

    return T;
  }

  async function run(ctx, log) {
    const T = checks(ctx); let pass = 0; const fails = [];
    for (const { name, fn } of T) {
      try { await fn(); pass++; log('ok   ' + name); } catch (e) { fails.push(name); log('FAIL ' + name + ' — ' + e.message); }
    }
    log(`\n${pass} / ${T.length} 合格` + (fails.length ? `（不合格 ${fails.length}）` : ''));
    return { pass, total: T.length, fails };
  }

  const api = { checks, run };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KS_TESTS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
