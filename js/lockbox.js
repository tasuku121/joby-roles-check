/* 鍵箱：パスワードを忘れても、回復コードで開けるようにする（vault.js は hr-eval と同じ中身のまま、外側に足す）
 * しくみ
 *  - データは「中の鍵」（ランダムな長い文字列。人は知らない）で暗号化する
 *  - 中の鍵を、パスワードと回復コード（あなた用・支援する人用の2つまで）で、それぞれ暗号化してしまう
 *  - どれか1つで中の鍵を取り出せれば、データが開く。パスワードを変えても、回復コードはそのまま使える
 *  - 回復コードは20文字（約100ビット）。当て推量では当たらないので、鍵づくりの回数は少なめ（速く開くため）
 * 前の形（パスワードだけで暗号化した1つの封筒）も開ける。開けたら、この形に作り直す。
 * 外へは何も送らない。回復コードそのものは保存しない（表示したら終わり）。 */
(function (root) {
  'use strict';
  const V = root.HR ? root.HR.vault : require('./vault.js');
  const crypto = () => root.crypto || require('node:crypto').webcrypto;
  const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // 読み違えやすい I・L・O・U は使わない（本人コードと同じ）
  const CODE_LEN = 20;
  const INNER_ITER = 100000;                         // 中の鍵と回復コード用（どちらも長いランダムな文字列）
  const SLOTS = ['ken', 'help'];                     // あなた用・支援する人用

  function randomText(n) {
    const a = new Uint8Array(n); crypto().getRandomValues(a);
    return Array.from(a, x => ALPHA[x & 31]).join('');
  }
  // 例：7KQ2-M9XD-4TRB-WN6H-PC3A
  function newCode() { return randomText(CODE_LEN).match(/.{4}/g).join('-'); }
  // 打ち込みのゆれを直す：小文字・空白・ハイフン、O→0、I/L→1。20文字にならなければ null
  function cleanCode(s) {
    const c = String(s || '').toUpperCase().replace(/[\s\-_.]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    return c.length === CODE_LEN && [...c].every(ch => ALPHA.includes(ch)) ? c : null;
  }

  const isBox = x => !!x && x.ksBox === 1 && V.isSealed(x.data) && !!x.keys && V.isSealed(x.keys.pw);
  const isLegacy = x => V.isSealed(x) && !isBox(x);

  async function sealKey(m, secret, iter) { return V.seal({ m }, await V.createKeyring(secret, iter)); }
  async function takeKey(env, secret) { const r = await V.open(env, secret); if (!r.obj || typeof r.obj.m !== 'string') throw new Error('bad-password-or-tampered'); return r.obj.m; }
  async function openData(box, m) { const r = await V.open(box.data, m); return { obj: r.obj, sess: { m, ring: r.ring } }; }

  // 新しく作る：パスワードと中身から。回復コードはまだ無い（setCode で作る）。pwIter はテスト用（ふだんは vault の60万回）
  async function create(password, obj, pwIter) {
    const m = randomText(40);
    const ring = await V.createKeyring(m, INNER_ITER);
    const box = { ksBox: 1, data: await V.seal(obj, ring), keys: { pw: await sealKey(m, password, pwIter) }, codes: {} };
    return { box, sess: { m, ring } };
  }
  // 中身だけを入れ直す（ふだんの保存）
  async function reseal(box, sess, obj) { return Object.assign({}, box, { data: await V.seal(obj, sess.ring) }); }

  // パスワードで開く。前の形なら legacy: true を返す（呼ぶ側で create して作り直す）
  async function openWithPassword(box, password) {
    if (isLegacy(box)) { const r = await V.open(box, password); return { obj: r.obj, sess: null, legacy: true }; }
    if (!isBox(box)) throw new Error('not-sealed');
    return openData(box, await takeKey(box.keys.pw, password));
  }
  // 回復コードで開く。どちらのコードで開いたか（slot）も返す
  async function openWithCode(box, code) {
    const c = cleanCode(code);
    if (!c || !isBox(box)) throw new Error('bad-code');
    for (const slot of SLOTS) {
      if (!box.keys[slot]) continue;
      try { const r = await openData(box, await takeKey(box.keys[slot], c)); r.slot = slot; return r; } catch (e) { /* 次のコードを試す */ }
    }
    throw new Error('bad-code');
  }
  async function checkPassword(box, password) {
    try { if (isLegacy(box)) await V.open(box, password); else await takeKey(box.keys.pw, password); return true; } catch (e) { return false; }
  }
  async function setPassword(box, sess, password, pwIter) {
    return Object.assign({}, box, { keys: Object.assign({}, box.keys, { pw: await sealKey(sess.m, password, pwIter) }) });
  }
  // 回復コードを作る・作り直す。前のコードは使えなくなる。コードは返すだけで、箱には入れない
  async function setCode(box, sess, slot, today) {
    if (!SLOTS.includes(slot)) throw new Error('bad-slot');
    const code = newCode();
    const keys = Object.assign({}, box.keys, { [slot]: await sealKey(sess.m, cleanCode(code), INNER_ITER) });
    const codes = Object.assign({}, box.codes, { [slot]: today || '' });
    return { box: Object.assign({}, box, { keys, codes }), code };
  }
  function dropCode(box, slot) {
    const keys = Object.assign({}, box.keys), codes = Object.assign({}, box.codes);
    delete keys[slot]; delete codes[slot];
    return Object.assign({}, box, { keys, codes });
  }
  const hasCode = (box, slot) => isBox(box) && !!box.keys[slot];

  const api = { CODE_LEN, INNER_ITER, SLOTS, newCode, cleanCode, isBox, isLegacy, create, reseal, openWithPassword, openWithCode, checkPassword, setPassword, setCode, dropCode, hasCode };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.HR = root.HR || {}).lockbox = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
