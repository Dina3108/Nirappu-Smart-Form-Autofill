(function (root) {
  'use strict';

  const ITERATIONS = 120000;

  function getCrypto() {
    if (typeof crypto !== 'undefined' && crypto.subtle) return crypto;
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto;
    }
    throw new Error('Web Crypto API unavailable');
  }

  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  async function deriveAesKey(password, saltBytes) {
    const c = getCrypto();
    const enc = new TextEncoder();
    const keyMaterial = await c.subtle.importKey(
      'raw',
      enc.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return c.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptJSON(dataObj, password) {
    if (!password) throw new Error('Password is required');
    const c = getCrypto();
    const salt = c.getRandomValues(new Uint8Array(16));
    const iv = c.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(dataObj));
    const cipherBuffer = await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

    return {
      v: 1,
      alg: 'AES-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: ITERATIONS,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuffer))
    };
  }

  async function decryptJSON(envelope, password) {
    if (!envelope || !envelope.ciphertext || !envelope.salt || !envelope.iv) {
      throw new Error('Invalid encrypted payload');
    }
    if (!password) throw new Error('Password is required');
    const c = getCrypto();
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const key = await deriveAesKey(password, salt);

    try {
      const plainBuffer = await c.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
      return JSON.parse(new TextDecoder().decode(plainBuffer));
    } catch (_) {
      throw new Error('Incorrect password or corrupted backup');
    }
  }

  async function createVaultVerifier(password) {
    return encryptJSON({ nirappuVault: true, createdAt: new Date().toISOString() }, password);
  }

  async function verifyVaultPassword(verifier, password) {
    try {
      const decoded = await decryptJSON(verifier, password);
      return Boolean(decoded && decoded.nirappuVault);
    } catch (_) {
      return false;
    }
  }

  root.NirappuCrypto = {
    encryptJSON,
    decryptJSON,
    createVaultVerifier,
    verifyVaultPassword
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.NirappuCrypto;
  }
})(typeof window !== 'undefined' ? window : globalThis);

