/* 保存データの暗号化（パスワードロック）
 * AES-256-GCM（暗号化＋改ざん検知）、鍵はパスワードから PBKDF2-SHA256（60万回）で作る。ブラウザ・Node 標準の Web Crypto のみ使用。
 * パスワードそのものは保存しない。忘れるとデータは戻せない（設計どおり）。 */
(function (root) {
  'use strict';
  const subtle = () => (root.crypto && root.crypto.subtle) || (typeof require === 'function' ? require('node:crypto').webcrypto.subtle : null);
  const rand = n => { const a = new Uint8Array(n); (root.crypto || require('node:crypto').webcrypto).getRandomValues(a); return a; };
  const ITERATIONS = 600000; // OWASP 2023 推奨値（PBKDF2-HMAC-SHA256）
  const MIN_LENGTH = 10;

  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  async function deriveKey(password, salt, iterations) {
    const base = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  // 鍵の束：パスワードを覚えずに、鍵と塩だけをメモリに持つ
  async function createKeyring(password, iterations) {
    const salt = rand(16), iter = iterations || ITERATIONS;
    return { key: await deriveKey(password, salt, iter), salt, iter };
  }

  async function seal(obj, ring) {
    const iv = rand(12);
    const data = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, ring.key, new TextEncoder().encode(JSON.stringify(obj))));
    return { hrVault: 1, alg: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iter: ring.iter, salt: b64(ring.salt), iv: b64(iv), data: b64(data) };
  }

  // 開ける：パスワードが違う・中身が書き換えられている → 'bad-password-or-tampered'
  async function open(envelope, password) {
    if (!isSealed(envelope)) throw new Error('not-sealed');
    const salt = unb64(envelope.salt), ring = { key: await deriveKey(password, salt, envelope.iter), salt, iter: envelope.iter };
    return { obj: await openWith(envelope, ring), ring };
  }
  async function openWith(envelope, ring) {
    try {
      const plain = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(envelope.iv) }, ring.key, unb64(envelope.data));
      return JSON.parse(new TextDecoder().decode(plain));
    } catch (e) { throw new Error('bad-password-or-tampered'); }
  }

  function isSealed(x) { return !!x && x.hrVault === 1 && typeof x.data === 'string' && typeof x.salt === 'string'; }

  // パスワードの最低条件：10文字以上・英字と数字を両方含む
  function checkPassword(p) {
    const errs = [];
    if (!p || p.length < MIN_LENGTH) errs.push('too-short');
    if (!/[A-Za-z]/.test(p || '') || !/\d/.test(p || '')) errs.push('need-letter-digit');
    return errs;
  }

  const api = { ITERATIONS, MIN_LENGTH, createKeyring, seal, open, openWith, isSealed, checkPassword };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.HR = root.HR || {}).vault = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
