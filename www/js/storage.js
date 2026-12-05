(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});
  const M = FZ.Models;
  const I = FZ.I18n;
  const D = I.DateUtils;
  const F = I.FormatUtils;

  const LS_KEYS = {
    STATE: "finanzen_web_v1_state",
    AUTO_BACKUP: "finanzen_web_v1_auto_backup",
    AI_CHAT: "finanzen_web_v1_ai_chat"
  };

  const ENCRYPTED_FORMAT_PASSWORD = "finanzen-enc-v1";
  const ENCRYPTED_FORMAT_AUTO = "finanzen-auto-v1";
  const BACKUP_PBKDF2_ITERATIONS = 100000;

  // ---------- UTF-8 & Base64 Helpers ----------
  function utf8ToBytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(String(str));
    }
    const s = unescape(encodeURIComponent(String(str)));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function bytesToUtf8(bytes) {
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }

  function bytesToBase64(bytes) {
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const clean = String(b64 || "").replace(/\s+/g, "");
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function randomBytes(len) {
    const out = new Uint8Array(len);
    if (global.crypto && typeof global.crypto.getRandomValues === "function") {
      global.crypto.getRandomValues(out);
    } else {
      for (let i = 0; i < len; i++) out[i] = Math.floor(Math.random() * 256);
    }
    return out;
  }

  // ---------- Pure-JS SHA-256 (bytes + hex) ----------
  const SHA_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function sha256Bytes(inputBytes) {
    const msgLen = inputBytes.length;
    const bitLen = msgLen * 8;
    const paddedLen = Math.ceil((msgLen + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(inputBytes);
    padded[msgLen] = 0x80;
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    padded[paddedLen - 8] = (hi >>> 24) & 0xff;
    padded[paddedLen - 7] = (hi >>> 16) & 0xff;
    padded[paddedLen - 6] = (hi >>> 8) & 0xff;
    padded[paddedLen - 5] = hi & 0xff;
    padded[paddedLen - 4] = (lo >>> 24) & 0xff;
    padded[paddedLen - 3] = (lo >>> 16) & 0xff;
    padded[paddedLen - 2] = (lo >>> 8) & 0xff;
    padded[paddedLen - 1] = lo & 0xff;

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Int32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));

    for (let i = 0; i < paddedLen; i += 64) {
      for (let t = 0; t < 16; t++) {
        const idx = i + t * 4;
        w[t] = (padded[idx] << 24) | (padded[idx + 1] << 16) | (padded[idx + 2] << 8) | padded[idx + 3];
      }
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + SHA_K[t] + w[t]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }

    const out = new Uint8Array(32);
    const words = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (let i = 0; i < 8; i++) {
      out[i * 4] = (words[i] >>> 24) & 0xff;
      out[i * 4 + 1] = (words[i] >>> 16) & 0xff;
      out[i * 4 + 2] = (words[i] >>> 8) & 0xff;
      out[i * 4 + 3] = words[i] & 0xff;
    }
    return out;
  }

  function sha256HexSync(str) {
    const bytes = sha256Bytes(utf8ToBytes(str));
    let hex = "";
    for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
    return hex;
  }

  function hmacSha256(keyBytes, dataBytes) {
    let k = keyBytes;
    if (k.length > 64) k = sha256Bytes(k);
    const ipad = new Uint8Array(64 + dataBytes.length);
    const opad = new Uint8Array(64 + 32);
    for (let i = 0; i < 64; i++) {
      const kb = i < k.length ? k[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    ipad.set(dataBytes, 64);
    opad.set(sha256Bytes(ipad), 64);
    return sha256Bytes(opad);
  }

  function pbkdf2Sha256Pure(passwordStr, saltBytes, iterations, keyBytesLen) {
    const passBytes = utf8ToBytes(passwordStr);
    const blockCount = Math.ceil(keyBytesLen / 32);
    const out = new Uint8Array(blockCount * 32);
    const saltBlock = new Uint8Array(saltBytes.length + 4);
    saltBlock.set(saltBytes);
    for (let b = 1; b <= blockCount; b++) {
      saltBlock[saltBytes.length] = (b >>> 24) & 0xff;
      saltBlock[saltBytes.length + 1] = (b >>> 16) & 0xff;
      saltBlock[saltBytes.length + 2] = (b >>> 8) & 0xff;
      saltBlock[saltBytes.length + 3] = b & 0xff;
      let u = hmacSha256(passBytes, saltBlock);
      const t = new Uint8Array(u);
      for (let it = 2; it <= iterations; it++) {
        u = hmacSha256(passBytes, u);
        for (let j = 0; j < 32; j++) t[j] ^= u[j];
      }
      out.set(t, (b - 1) * 32);
    }
    return out.subarray(0, keyBytesLen);
  }

  // ---------- Pure-JS AES-256-GCM (fallback if crypto.subtle is unavailable on file://) ----------
  const AES_SBOX = new Uint8Array([
    0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
    0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
    0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
    0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
    0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
    0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
    0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
    0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
    0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
    0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
    0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
    0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
    0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
    0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
    0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
    0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16
  ]);
  const AES_RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40];

  function aes256ExpandKey(key32) {
    const rk = new Uint8Array(240);
    rk.set(key32);
    let i = 32;
    let rconIdx = 0;
    while (i < 240) {
      let t0 = rk[i - 4], t1 = rk[i - 3], t2 = rk[i - 2], t3 = rk[i - 1];
      if (i % 32 === 0) {
        const tmp = t0;
        t0 = AES_SBOX[t1] ^ AES_RCON[rconIdx++];
        t1 = AES_SBOX[t2];
        t2 = AES_SBOX[t3];
        t3 = AES_SBOX[tmp];
      } else if (i % 32 === 16) {
        t0 = AES_SBOX[t0]; t1 = AES_SBOX[t1]; t2 = AES_SBOX[t2]; t3 = AES_SBOX[t3];
      }
      rk[i] = rk[i - 32] ^ t0;
      rk[i + 1] = rk[i - 31] ^ t1;
      rk[i + 2] = rk[i - 30] ^ t2;
      rk[i + 3] = rk[i - 29] ^ t3;
      i += 4;
    }
    return rk;
  }

  function xtime(a) { return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff; }

  function aes256EncryptBlock(rk, block16) {
    const s = new Uint8Array(block16);
    for (let i = 0; i < 16; i++) s[i] ^= rk[i];
    for (let round = 1; round <= 14; round++) {
      for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
      let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
      t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
      t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
      if (round < 14) {
        for (let c = 0; c < 4; c++) {
          const i = c * 4;
          const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
          const u = a0 ^ a1 ^ a2 ^ a3;
          s[i] ^= u ^ xtime(a0 ^ a1);
          s[i + 1] ^= u ^ xtime(a1 ^ a2);
          s[i + 2] ^= u ^ xtime(a2 ^ a3);
          s[i + 3] ^= u ^ xtime(a3 ^ a0);
        }
      }
      const off = round * 16;
      for (let i = 0; i < 16; i++) s[i] ^= rk[off + i];
    }
    return s;
  }

  function gcmMul(x, y) {
    const z = new Uint8Array(16);
    const v = new Uint8Array(y);
    for (let i = 0; i < 128; i++) {
      if ((x[i >> 3] >> (7 - (i & 7))) & 1) {
        for (let k = 0; k < 16; k++) z[k] ^= v[k];
      }
      const lsb = v[15] & 1;
      for (let k = 15; k > 0; k--) v[k] = (v[k] >>> 1) | ((v[k - 1] & 1) << 7);
      v[0] >>>= 1;
      if (lsb) v[0] ^= 0xe1;
    }
    return z;
  }

  function ghash(H, dataBytes) {
    let tag = new Uint8Array(16);
    for (let i = 0; i < dataBytes.length; i += 16) {
      for (let j = 0; j < 16 && (i + j) < dataBytes.length; j++) {
        tag[j] ^= dataBytes[i + j];
      }
      tag = gcmMul(tag, H);
    }
    const lenBlock = new Uint8Array(16);
    const bitLen = dataBytes.length * 8;
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    lenBlock[8] = (hi >>> 24) & 0xff;
    lenBlock[9] = (hi >>> 16) & 0xff;
    lenBlock[10] = (hi >>> 8) & 0xff;
    lenBlock[11] = hi & 0xff;
    lenBlock[12] = (lo >>> 24) & 0xff;
    lenBlock[13] = (lo >>> 16) & 0xff;
    lenBlock[14] = (lo >>> 8) & 0xff;
    lenBlock[15] = lo & 0xff;
    for (let j = 0; j < 16; j++) tag[j] ^= lenBlock[j];
    return gcmMul(tag, H);
  }

  function gcmInc32(cb) {
    const out = new Uint8Array(cb);
    for (let i = 15; i >= 12; i--) {
      out[i] = (out[i] + 1) & 0xff;
      if (out[i] !== 0) break;
    }
    return out;
  }

  function aes256GcmCryptPure(key32, iv12, inputBytes, encrypt) {
    const rk = aes256ExpandKey(key32);
    const H = aes256EncryptBlock(rk, new Uint8Array(16));
    const j0 = new Uint8Array(16);
    j0.set(iv12);
    j0[15] = 1;

    const dataLen = encrypt ? inputBytes.length : (inputBytes.length - 16);
    if (!encrypt && dataLen < 0) throw new Error("Invalid ciphertext");
    const out = new Uint8Array(dataLen);

    let cb = new Uint8Array(j0);
    for (let off = 0; off < dataLen; off += 16) {
      cb = gcmInc32(cb);
      const ks = aes256EncryptBlock(rk, cb);
      const lim = Math.min(16, dataLen - off);
      for (let j = 0; j < lim; j++) out[off + j] = inputBytes[off + j] ^ ks[j];
    }

    const ctForTag = encrypt ? out : inputBytes.subarray(0, dataLen);
    const gh = ghash(H, ctForTag);
    const ej0 = aes256EncryptBlock(rk, j0);
    const computedTag = new Uint8Array(16);
    for (let i = 0; i < 16; i++) computedTag[i] = gh[i] ^ ej0[i];

    if (encrypt) {
      const joined = new Uint8Array(out.length + 16);
      joined.set(out);
      joined.set(computedTag, out.length);
      return joined;
    }

    let diff = 0;
    for (let i = 0; i < 16; i++) diff |= (computedTag[i] ^ inputBytes[dataLen + i]);
    if (diff !== 0) throw new Error("Incorrect password or corrupted encrypted backup");
    return out;
  }

  async function deriveBackupAesKeyBytes(password, saltBytes, iterations) {
    const subtle = global.crypto && global.crypto.subtle;
    if (subtle) {
      const keyMat = await subtle.importKey("raw", utf8ToBytes(password), "PBKDF2", false, ["deriveBits"]);
      const bits = await subtle.deriveBits(
        { name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" },
        keyMat,
        256
      );
      return new Uint8Array(bits);
    }
    return pbkdf2Sha256Pure(password, saltBytes, iterations, 32);
  }

  async function aes256GcmEncrypt(key32, iv12, plainBytes) {
    const subtle = global.crypto && global.crypto.subtle;
    if (subtle) {
      const k = await subtle.importKey("raw", key32, { name: "AES-GCM" }, false, ["encrypt"]);
      const buf = await subtle.encrypt({ name: "AES-GCM", iv: iv12, tagLength: 128 }, k, plainBytes);
      return new Uint8Array(buf);
    }
    return aes256GcmCryptPure(key32, iv12, plainBytes, true);
  }

  async function aes256GcmDecrypt(key32, iv12, cipherAndTagBytes) {
    const subtle = global.crypto && global.crypto.subtle;
    if (subtle) {
      const k = await subtle.importKey("raw", key32, { name: "AES-GCM" }, false, ["decrypt"]);
      const buf = await subtle.decrypt({ name: "AES-GCM", iv: iv12, tagLength: 128 }, k, cipherAndTagBytes);
      return new Uint8Array(buf);
    }
    return aes256GcmCryptPure(key32, iv12, cipherAndTagBytes, false);
  }

  function isEncryptedBackup(rawText) {
    const clean = String(rawText || "").replace(/^[\uFEFF\uFFFE\u0000]+/, "").trim();
    if (!clean.startsWith("{")) return false;
    try {
      const obj = JSON.parse(clean);
      return Boolean(obj && obj.encrypted === true && (obj.format === ENCRYPTED_FORMAT_PASSWORD || obj.format === ENCRYPTED_FORMAT_AUTO));
    } catch (_) {
      return false;
    }
  }

  function getEncryptedBackupFormat(rawText) {
    try {
      const clean = String(rawText || "").replace(/^[\uFEFF\uFFFE\u0000]+/, "").trim();
      const obj = JSON.parse(clean);
      return obj && obj.format ? String(obj.format) : "";
    } catch (_) {
      return "";
    }
  }

  // Exact match to SecurityUtils.kt encryptBackupJson (finanzen-enc-v1)
  async function encryptBackupJson(plainJson, password) {
    const pass = String(password || "");
    if (!pass) throw new Error("Password must not be empty");
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const keyBytes = await deriveBackupAesKeyBytes(pass, salt, BACKUP_PBKDF2_ITERATIONS);
    const cipherBytes = await aes256GcmEncrypt(keyBytes, iv, utf8ToBytes(plainJson));
    return JSON.stringify({
      app: "FinanZen",
      encrypted: true,
      format: ENCRYPTED_FORMAT_PASSWORD,
      kdf: "PBKDF2WithHmacSHA256",
      iterations: BACKUP_PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(cipherBytes),
      exportedAtMillis: Date.now()
    });
  }

  // Exact match to SecurityUtils.kt decryptBackupJson (finanzen-enc-v1)
  async function decryptBackupJson(encryptedEnvelope, password) {
    const pass = String(password || "");
    if (!pass) throw new Error("Ingresa la contraseña del respaldo.");
    const clean = String(encryptedEnvelope || "").replace(/^[\uFEFF\uFFFE\u0000]+/, "").trim();
    const obj = JSON.parse(clean);
    if (!obj || obj.encrypted !== true) throw new Error("El respaldo no está cifrado.");
    if (obj.format === ENCRYPTED_FORMAT_AUTO) {
      throw new Error("Los respaldos cifrados con clave automática de Android (finanzen-auto-v1) solo pueden restaurarse en ese dispositivo Android.");
    }
    if (obj.format !== ENCRYPTED_FORMAT_PASSWORD) {
      throw new Error("Formato de respaldo cifrado no soportado.");
    }
    const iterations = Math.min(500000, Math.max(10000, parseInt(obj.iterations, 10) || BACKUP_PBKDF2_ITERATIONS));
    const salt = base64ToBytes(obj.salt);
    const iv = base64ToBytes(obj.iv);
    const cipher = base64ToBytes(obj.ciphertext);
    const keyBytes = await deriveBackupAesKeyBytes(pass, salt, iterations);
    const plainBytes = await aes256GcmDecrypt(keyBytes, iv, cipher);
    return bytesToUtf8(plainBytes);
  }

  function hashPin(pin, salt) {
    const s = salt || M.uuid().slice(0, 12);
    return { salt: s, hash: sha256HexSync(`${s}:${String(pin || "")}:FinanZenSalt`) };
  }

  function verifyPin(pin, settings) {
    if (!settings || !settings.pinHash) return true;
    const check = hashPin(pin, settings.pinSalt || "");
    return check.hash === settings.pinHash;
  }

  // ---------- Fresh Initial State & Bidirectional Normalization ----------
  function createEmptyState() {
    return {
      schemaVersion: 4,
      settings: M.defaultSettings(),
      categories: M.defaultCategories(),
      accounts: M.defaultAccounts(),
      movements: [],
      budgets: [],
      goals: [],
      debts: [],
      recurringRules: [],
      hasManualData: false
    };
  }

  function parseOptionalId(val) {
    if (val === null || val === undefined) return null;
    const s = String(val).trim();
    if (!s || s.toLowerCase() === "null") return null;
    return s;
  }

  function normalizeColorHex(raw, fallback) {
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (typeof raw === "string") return M.colorToLong(raw);
    return fallback;
  }

  function normalizeSettings(rawS, baseS) {
    const s = Object.assign({}, baseS, rawS || {});
    if (rawS && typeof rawS.hasCompletedInitialSetup === "boolean") {
      s.initialSetupCompleted = rawS.hasCompletedInitialSetup;
    }
    if (rawS && typeof rawS.hasSeenOnboarding === "boolean") {
      s.onboardingCompleted = rawS.hasSeenOnboarding;
    }
    if (rawS && typeof rawS.weeklyAutoBackupEnabled === "boolean") {
      s.autoBackupEnabled = rawS.weeklyAutoBackupEnabled;
    }
    if (!s.currencyCode) s.currencyCode = "USD";
    s.currencyCode = String(s.currencyCode).toUpperCase();
    if (!s.currencySymbol) s.currencySymbol = F.currencyOption(s.currencyCode).defaultSymbol;
    if (!Array.isArray(s.salaryWeekdays)) {
      s.salaryWeekdays = Array.isArray(rawS && rawS.salaryWeekdays) ? rawS.salaryWeekdays.map(Number).filter((d) => d >= 1 && d <= 7) : [];
    }
    if (!Array.isArray(s.customTags)) {
      s.customTags = baseS.customTags.slice();
    }
    if (!s.fxRatesMap || typeof s.fxRatesMap !== "object") s.fxRatesMap = {};
    return s;
  }

  function normalizeCategory(c, idx) {
    return {
      id: String(c.id || ("cat_" + M.uuid())),
      name: String(c.name || "Categoría").trim(),
      type: c.type === M.MovementType.INCOME ? M.MovementType.INCOME : M.MovementType.EXPENSE,
      iconKey: String(c.iconKey || "category"),
      colorHex: normalizeColorHex(c.colorHex, 0xff007bff),
      defaultNature: c.defaultNature || M.ExpenseNature.NECESSARY,
      orderIndex: Number.isFinite(Number(c.sortOrder)) ? Number(c.sortOrder) : (Number.isFinite(Number(c.orderIndex)) ? Number(c.orderIndex) : idx),
      isCustom: Boolean(c.isCustom)
    };
  }

  function normalizeAccount(a) {
    return {
      id: String(a.id || ("acc_" + M.uuid())),
      name: String(a.name || "Cuenta").trim(),
      type: M.AccountType[a.type] || M.AccountType.BANK,
      initialBalance: F.round2(Number(a.initialBalance) || 0),
      colorHex: normalizeColorHex(a.colorHex, 0xff007bff),
      iconKey: String(a.iconKey || "wallet"),
      creditLimit: F.round2(Math.max(0, Number(a.creditLimit) || 0)),
      cutoffDay: Math.min(31, Math.max(1, parseInt(a.cutoffDay, 10) || 20)),
      paymentDueDay: Math.min(31, Math.max(1, parseInt(a.paymentDueDay, 10) || 5)),
      currencyCode: parseOptionalId(a.currencyCode)
    };
  }

  function normalizeMovement(m, fallbackDate) {
    const recId = parseOptionalId(m.recurringId !== undefined ? m.recurringId : m.recurringRuleId);
    const fxRate = Number(m.fxRateToPrimary);
    const destAmt = Number(m.destinationAmount !== undefined ? m.destinationAmount : m.convertedToAmount);
    return {
      id: String(m.id || ("mov_" + M.uuid())),
      type: M.MovementType[m.type] || M.MovementType.EXPENSE,
      amount: F.round2(Math.max(0, Number(m.amount) || 0)),
      currencyCode: parseOptionalId(m.currencyCode),
      fxRateToPrimary: fxRate > 0 && Number.isFinite(fxRate) ? fxRate : null,
      convertedToAmount: destAmt > 0 && Number.isFinite(destAmt) ? F.round2(destAmt) : null,
      categoryId: String(m.categoryId || (m.type === M.MovementType.INCOME ? "cat_inc_other" : "cat_exp_other")),
      subcategory: String(m.subcategory || ""),
      accountId: String(m.accountId || "acc_cash"),
      toAccountId: parseOptionalId(m.toAccountId),
      nature: m.expenseNature || m.nature || M.ExpenseNature.NECESSARY,
      paymentMethod: m.paymentMethod || M.PaymentMethod.DEBIT_CARD,
      dateKey: parseInt(m.dateKey, 10) || fallbackDate,
      description: String(m.description || ""),
      note: String(m.notes !== undefined ? m.notes : (m.note || "")),
      tags: Array.isArray(m.tags) ? m.tags.map(String) : [],
      isRecurringInstance: Boolean(m.isRecurringInstance || recId),
      recurringRuleId: recId,
      createdAtMillis: Number(m.createdAtMillis) || Date.now()
    };
  }

  function normalizeRecurringRule(r, fallbackDate) {
    const dk = parseInt(r.nextDueDateKey, 10) || fallbackDate;
    const active = r.isPaused !== undefined ? !Boolean(r.isPaused) : (r.active !== false);
    const anchor = parseInt(r.anchorDay !== undefined ? r.anchorDay : r.anchorDayOfMonth, 10) || D.dayOf(dk);
    return {
      id: String(r.id || ("rule_" + M.uuid())),
      title: String(r.description !== undefined ? r.description : (r.title || "Recurrente")),
      type: M.MovementType[r.type] || M.MovementType.EXPENSE,
      amount: F.round2(Math.max(0, Number(r.amount) || 0)),
      currencyCode: parseOptionalId(r.currencyCode),
      categoryId: String(r.categoryId || (r.type === M.MovementType.INCOME ? "cat_inc_other" : "cat_exp_other")),
      subcategory: String(r.subcategory || ""),
      accountId: String(r.accountId || "acc_bank"),
      toAccountId: parseOptionalId(r.toAccountId),
      nature: r.expenseNature || r.nature || M.ExpenseNature.NECESSARY,
      paymentMethod: r.paymentMethod || M.PaymentMethod.TRANSFER,
      frequency: M.RecurringFrequency[r.frequency] || M.RecurringFrequency.MONTHLY,
      anchorDayOfMonth: Math.min(31, Math.max(1, anchor)),
      nextDueDateKey: dk,
      lastGeneratedDateKey: r.lastGeneratedDateKey || null,
      active,
      tags: Array.isArray(r.tags) ? r.tags.map(String) : ["Fijo"],
      note: String(r.note || r.notes || "")
    };
  }

  function normalizeBudget(b, curMk) {
    return {
      id: String(b.id || ("b_" + M.uuid())),
      monthKey: parseInt(b.monthKey, 10) || curMk,
      categoryId: parseOptionalId(b.categoryId),
      limitAmount: F.round2(Math.max(0, Number(b.limitAmount) || 0)),
      autoCarryover: Boolean(b.autoCarryOver !== undefined ? b.autoCarryOver : b.autoCarryover),
      alertThresholdPercent: Math.min(100, Math.max(50, parseInt(b.alertThresholdPercent, 10) || 80))
    };
  }

  function normalizeGoal(g, fallbackDate) {
    return {
      id: String(g.id || ("goal_" + M.uuid())),
      title: String(g.name !== undefined ? g.name : (g.title || "Meta")),
      targetAmount: F.round2(Math.max(0, Number(g.targetAmount) || 0)),
      currentAmount: F.round2(Math.max(0, Number(g.savedAmount !== undefined ? g.savedAmount : g.currentAmount) || 0)),
      deadlineDateKey: parseInt(g.deadlineDateKey, 10) || D.addMonths(fallbackDate, 6),
      linkedAccountId: parseOptionalId(g.linkedAccountId),
      currencyCode: parseOptionalId(g.currencyCode),
      colorHex: normalizeColorHex(g.colorHex, 0xff10b981),
      iconKey: String(g.iconKey || "savings"),
      isDebtGoal: Boolean(g.isDebtGoal)
    };
  }

  function normalizeDebt(d, fallbackDate) {
    const total = F.round2(Math.max(0, Number(d.totalAmount) || 0));
    let rem = total;
    if (d.remainingAmount !== undefined && d.remainingAmount !== null) {
      rem = F.round2(Math.max(0, Number(d.remainingAmount) || 0));
    } else if (d.paidAmount !== undefined && d.paidAmount !== null) {
      const paid = Math.min(total, Math.max(0, Number(d.paidAmount) || 0));
      rem = F.round2(Math.max(0, total - paid));
    }
    return {
      id: String(d.id || ("debt_" + M.uuid())),
      title: String(d.description !== undefined ? d.description : (d.title || d.personOrEntity || "Deuda")),
      personName: String(d.personOrEntity !== undefined ? d.personOrEntity : (d.personName || "")),
      kind: M.DebtKind[d.kind] || M.DebtKind.OWED_BY_ME,
      totalAmount: total,
      remainingAmount: rem,
      annualInterestRate: F.round2(Math.max(0, Number(d.annualInterestRate) || 0)),
      minimumMonthlyPayment: F.round2(Math.max(0, Number(d.minimumPayment !== undefined ? d.minimumPayment : d.minimumMonthlyPayment) || 0)),
      dueDateKey: parseInt(d.dueDateKey, 10) || D.addMonths(fallbackDate, 6),
      currencyCode: parseOptionalId(d.currencyCode),
      isInUse: Boolean(d.isInUse),
      accountId: parseOptionalId(d.accountId),
      isSettled: Boolean(d.isSettled) || rem <= 0.01,
      note: String(d.note || "")
    };
  }

  function normalizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== "object") return base;
    const today = D.todayKey();
    const curMk = D.currentMonthKey();

    const settings = normalizeSettings(raw.settings, base.settings);
    const categories = Array.isArray(raw.categories) && raw.categories.length
      ? raw.categories.map((c, idx) => normalizeCategory(c, idx))
      : base.categories;
    const accounts = Array.isArray(raw.accounts) && raw.accounts.length
      ? raw.accounts.map(normalizeAccount)
      : base.accounts;
    const movements = Array.isArray(raw.movements)
      ? raw.movements.map((m) => normalizeMovement(m, today)).filter((m) => m.amount > 0)
      : [];
    const budgets = Array.isArray(raw.budgets)
      ? raw.budgets.map((b) => normalizeBudget(b, curMk)).filter((b) => b.limitAmount > 0)
      : [];
    const goals = Array.isArray(raw.goals)
      ? raw.goals.map((g) => normalizeGoal(g, today)).filter((g) => g.targetAmount > 0)
      : [];
    const debts = Array.isArray(raw.debts)
      ? raw.debts.map((d) => normalizeDebt(d, today)).filter((d) => d.totalAmount > 0)
      : [];
    const recurringRules = Array.isArray(raw.recurringRules)
      ? raw.recurringRules.map((r) => normalizeRecurringRule(r, today)).filter((r) => r.amount > 0)
      : [];

    const hasManualData = typeof raw.hasManualData === "boolean"
      ? raw.hasManualData
      : movements.some((m) => !String(m.id || "").startsWith("sample_"));

    return {
      schemaVersion: 4,
      settings,
      categories,
      accounts,
      movements,
      budgets,
      goals,
      debts,
      recurringRules,
      hasManualData
    };
  }

  function loadState() {
    try {
      const txt = global.localStorage.getItem(LS_KEYS.STATE);
      if (!txt) return createEmptyState();
      return normalizeState(JSON.parse(txt));
    } catch (_) {
      return createEmptyState();
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(LS_KEYS.STATE, JSON.stringify(state));
      maybeSaveAutoBackup(state);
      return true;
    } catch (_) {
      return false;
    }
  }

  function maybeSaveAutoBackup(state) {
    if (!state || !state.settings || !state.settings.autoBackupEnabled) return;
    if (!state.movements || state.movements.length === 0) return;
    const now = Date.now();
    const last = Number(state.settings.autoBackupLastMillis) || 0;
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    if (now - last >= weekMs) {
      try {
        const snapshot = { savedAtMillis: now, payload: state };
        global.localStorage.setItem(LS_KEYS.AUTO_BACKUP, JSON.stringify(snapshot));
        state.settings.autoBackupLastMillis = now;
        global.localStorage.setItem(LS_KEYS.STATE, JSON.stringify(state));
      } catch (_) {}
    }
  }

  function saveManualAutoBackupSnapshot(state) {
    try {
      const now = Date.now();
      global.localStorage.setItem(LS_KEYS.AUTO_BACKUP, JSON.stringify({ savedAtMillis: now, payload: state }));
      state.settings.autoBackupLastMillis = now;
      global.localStorage.setItem(LS_KEYS.STATE, JSON.stringify(state));
      return now;
    } catch (_) {
      return 0;
    }
  }

  function loadAutoBackupSnapshot() {
    try {
      const txt = global.localStorage.getItem(LS_KEYS.AUTO_BACKUP);
      if (!txt) return null;
      const obj = JSON.parse(txt);
      if (obj && obj.payload) return obj;
      return null;
    } catch (_) {
      return null;
    }
  }

  // ---------- Auto Carry-Over Budgets & Recurring Materializer (matches Android FinanZenRepository) ----------
  function ensureCurrentMonthBudgetsCarryOver(state) {
    const curMk = D.currentMonthKey();
    const allBudgets = state.budgets || [];
    if (allBudgets.length === 0 || allBudgets.some((b) => b.monthKey === curMk)) {
      return { state, addedCount: 0 };
    }
    let probe = curMk;
    let src = [];
    for (let i = 0; i < 3; i++) {
      probe = D.prevMonthKey(probe);
      const cand = allBudgets.filter((b) => b.monthKey === probe && b.autoCarryover);
      if (cand.length > 0) {
        src = cand;
        break;
      }
    }
    if (src.length === 0) return { state, addedCount: 0 };
    const copied = src.map((prev) => ({
      id: "b_" + M.uuid(),
      monthKey: curMk,
      categoryId: prev.categoryId || null,
      limitAmount: prev.limitAmount,
      autoCarryover: Boolean(prev.autoCarryover),
      alertThresholdPercent: prev.alertThresholdPercent || state.settings.budgetAlertThresholdPct || 80
    }));
    state.budgets = [...allBudgets, ...copied];
    return { state, addedCount: copied.length };
  }

  function materializeRecurringRules(state) {
    const todayKey = D.todayKey();
    let changed = false;
    const added = [];
    const rules = (state.recurringRules || []).map((r) => {
      if (!r.active) return r;
      const copy = Object.assign({}, r);
      let guard = 0;
      while (copy.nextDueDateKey <= todayKey && guard < 24) {
        guard += 1;
        changed = true;
        added.push({
          id: "rec_" + M.uuid(),
          type: copy.type,
          amount: copy.amount,
          currencyCode: copy.currencyCode || null,
          fxRateToPrimary: null,
          convertedToAmount: null,
          categoryId: copy.categoryId,
          subcategory: copy.subcategory || "",
          accountId: copy.accountId,
          toAccountId: copy.toAccountId || null,
          nature: copy.nature || M.ExpenseNature.NECESSARY,
          paymentMethod: copy.paymentMethod || M.PaymentMethod.TRANSFER,
          dateKey: copy.nextDueDateKey,
          description: copy.title || "Recurrente",
          note: copy.note || "",
          tags: Array.isArray(copy.tags) ? copy.tags.slice() : ["Fijo"],
          isRecurringInstance: true,
          recurringRuleId: copy.id,
          createdAtMillis: Date.now()
        });
        copy.lastGeneratedDateKey = copy.nextDueDateKey;
        copy.nextDueDateKey = D.nextRecurringDueKey(copy.nextDueDateKey, copy.frequency, copy.anchorDayOfMonth || D.dayOf(copy.nextDueDateKey));
      }
      return copy;
    });

    if (changed) {
      state.recurringRules = rules;
      state.movements = [...added, ...(state.movements || [])];
    }
    return { state, addedCount: added.length };
  }

  // ---------- 12-Month Sample Generator ----------
  function generate12MonthsSample(currentSettings) {
    const s = Object.assign({}, currentSettings || M.defaultSettings());
    const lang = s.language || "ES";
    const en = lang === "EN";
    const todayKey = D.todayKey();
    const curMk = D.monthKeyFromDateKey(todayKey);

    const accounts = [
      { id: "acc_cash", name: en ? "Cash" : "Efectivo", type: M.AccountType.CASH, initialBalance: 240, colorHex: 0xff10b981, iconKey: "wallet", creditLimit: 0, cutoffDay: 20, paymentDueDay: 5, currencyCode: null },
      { id: "acc_bank", name: en ? "Main Account" : "Cuenta Principal", type: M.AccountType.BANK, initialBalance: 1450, colorHex: 0xff007bff, iconKey: "bank", creditLimit: 0, cutoffDay: 20, paymentDueDay: 5, currencyCode: null },
      { id: "acc_savings", name: en ? "Savings" : "Ahorros", type: M.AccountType.SAVINGS, initialBalance: 2800, colorHex: 0xff0891b2, iconKey: "savings", creditLimit: 0, cutoffDay: 20, paymentDueDay: 5, currencyCode: null },
      { id: "acc_card", name: en ? "Visa Gold" : "Tarjeta Visa", type: M.AccountType.CREDIT_CARD, initialBalance: -180, colorHex: 0xff8b5cf6, iconKey: "credit_card", creditLimit: 2500, cutoffDay: 18, paymentDueDay: 5, currencyCode: null },
      { id: "acc_wallet", name: en ? "Digital Wallet" : "Billetera Digital", type: M.AccountType.DIGITAL_WALLET, initialBalance: 320, colorHex: 0xfff97316, iconKey: "smartphone", creditLimit: 0, cutoffDay: 20, paymentDueDay: 5, currencyCode: null }
    ];

    const movements = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const months = [];
    let mkCursor = curMk;
    for (let i = 0; i < 12; i++) {
      months.unshift(mkCursor);
      mkCursor = D.prevMonthKey(mkCursor);
    }

    months.forEach((mk, idx) => {
      const y = Math.floor(mk / 100);
      const m = mk % 100;
      const maxD = D.daysInMonth(y, m);
      const capD = mk === curMk ? D.dayOf(todayKey) : maxD;
      const dClamp = (d) => Math.min(d, capD);

      movements.push({
        id: `sample_sal_${mk}`, type: M.MovementType.INCOME, amount: 2150 + (idx % 3) * 50,
        currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
        categoryId: "cat_inc_salary", subcategory: "", accountId: "acc_bank", toAccountId: null,
        nature: M.ExpenseNature.NECESSARY, paymentMethod: M.PaymentMethod.TRANSFER,
        dateKey: D.toDateKey(y, m, 1), description: en ? "Monthly salary" : "Salario mensual",
        note: "", tags: [en ? "Fixed" : "Fijo"], isRecurringInstance: true, recurringRuleId: "rule_salary",
        createdAtMillis: Date.now() - (12 - idx) * 86400000
      });

      if (capD >= 15) {
        movements.push({
          id: `sample_free_${mk}`, type: M.MovementType.INCOME, amount: Math.round(280 + rand() * 340),
          currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
          categoryId: "cat_inc_freelance", subcategory: "", accountId: "acc_wallet", toAccountId: null,
          nature: M.ExpenseNature.NECESSARY, paymentMethod: M.PaymentMethod.DIGITAL_WALLET,
          dateKey: D.toDateKey(y, m, 14), description: en ? "Design & consulting" : "Consultoría freelance",
          note: "", tags: [en ? "Work" : "Trabajo"], isRecurringInstance: false, recurringRuleId: null,
          createdAtMillis: Date.now() - (12 - idx) * 80000000
        });
      }

      movements.push({
        id: `sample_rent_${mk}`, type: M.MovementType.EXPENSE, amount: 640,
        currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
        categoryId: "cat_exp_housing", subcategory: "", accountId: "acc_bank", toAccountId: null,
        nature: M.ExpenseNature.NECESSARY, paymentMethod: M.PaymentMethod.TRANSFER,
        dateKey: D.toDateKey(y, m, dClamp(3)), description: en ? "Apartment rent" : "Alquiler vivienda",
        note: "", tags: [en ? "Fixed" : "Fijo", en ? "Home" : "Hogar"], isRecurringInstance: true, recurringRuleId: "rule_rent",
        createdAtMillis: Date.now() - (12 - idx) * 76000000
      });

      if (capD >= 6) {
        movements.push({
          id: `sample_util_${mk}`, type: M.MovementType.EXPENSE, amount: Math.round(85 + rand() * 35),
          currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
          categoryId: "cat_exp_utilities", subcategory: "", accountId: "acc_bank", toAccountId: null,
          nature: M.ExpenseNature.NECESSARY, paymentMethod: M.PaymentMethod.DEBIT_CARD,
          dateKey: D.toDateKey(y, m, 6), description: en ? "Power & Fiber Internet" : "Electricidad e Internet",
          note: "", tags: [en ? "Fixed" : "Fijo"], isRecurringInstance: true, recurringRuleId: "rule_util",
          createdAtMillis: Date.now() - (12 - idx) * 72000000
        });
      }

      for (let d = 2; d <= capD; d += 3) {
        const amt = Math.round(28 + rand() * 52);
        movements.push({
          id: `sample_food_${mk}_${d}`, type: M.MovementType.EXPENSE, amount: amt,
          currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
          categoryId: "cat_exp_food", subcategory: "", accountId: d % 2 === 0 ? "acc_cash" : "acc_bank", toAccountId: null,
          nature: M.ExpenseNature.NECESSARY, paymentMethod: d % 2 === 0 ? M.PaymentMethod.CASH : M.PaymentMethod.DEBIT_CARD,
          dateKey: D.toDateKey(y, m, d), description: d % 6 === 2 ? (en ? "Supermarket groceries" : "Compra supermercado") : (en ? "Fresh market & lunch" : "Mercado y almuerzo"),
          note: "", tags: [en ? "Home" : "Hogar"], isRecurringInstance: false, recurringRuleId: null,
          createdAtMillis: Date.now() - (12 - idx) * 50000000 - d * 10000
        });
      }

      if (capD >= 10) {
        movements.push({
          id: `sample_trans_${mk}`, type: M.MovementType.EXPENSE, amount: Math.round(55 + rand() * 35),
          currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
          categoryId: "cat_exp_transport", subcategory: "", accountId: "acc_cash", toAccountId: null,
          nature: M.ExpenseNature.NECESSARY, paymentMethod: M.PaymentMethod.CASH,
          dateKey: D.toDateKey(y, m, 10), description: en ? "Fuel & city transit" : "Combustible y transporte",
          note: "", tags: [], isRecurringInstance: false, recurringRuleId: null,
          createdAtMillis: Date.now() - (12 - idx) * 40000000
        });
      }

      if (capD >= 18) {
        movements.push({
          id: `sample_leis_${mk}`, type: M.MovementType.EXPENSE, amount: Math.round(65 + rand() * 75),
          currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
          categoryId: "cat_exp_leisure", subcategory: "", accountId: "acc_card", toAccountId: null,
          nature: M.ExpenseNature.UNNECESSARY, paymentMethod: M.PaymentMethod.CREDIT_CARD,
          dateKey: D.toDateKey(y, m, 18), description: en ? "Weekend dining & cinema" : "Cena y cine fin de semana",
          note: "", tags: ["Personal"], isRecurringInstance: false, recurringRuleId: null,
          createdAtMillis: Date.now() - (12 - idx) * 30000000
        });

        movements.push({
          id: `sample_sav_tr_${mk}`, type: M.MovementType.TRANSFER, amount: 320,
          currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
          categoryId: "cat_exp_savings", subcategory: "", accountId: "acc_bank", toAccountId: "acc_savings",
          nature: M.ExpenseNature.SAVINGS_INVESTMENT, paymentMethod: M.PaymentMethod.TRANSFER,
          dateKey: D.toDateKey(y, m, 12), description: en ? "Monthly savings transfer" : "Aporte mensual a ahorros",
          note: "", tags: [en ? "Fixed" : "Fijo"], isRecurringInstance: false, recurringRuleId: null,
          createdAtMillis: Date.now() - (12 - idx) * 20000000
        });
      }

      if (capD >= 22) {
        movements.push({
          id: `sample_subs_${mk}`, type: M.MovementType.EXPENSE, amount: 24,
          currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
          categoryId: "cat_exp_subs", subcategory: "", accountId: "acc_card", toAccountId: null,
          nature: M.ExpenseNature.UNNECESSARY, paymentMethod: M.PaymentMethod.CREDIT_CARD,
          dateKey: D.toDateKey(y, m, 22), description: en ? "Streaming & cloud apps" : "Suscripciones digitales",
          note: "", tags: [en ? "Fixed" : "Fijo"], isRecurringInstance: true, recurringRuleId: "rule_subs",
          createdAtMillis: Date.now() - (12 - idx) * 10000000
        });
      }
    });

    for (let i = 0; i < 6; i++) {
      const dk = D.addDays(todayKey, -i);
      movements.push({
        id: `sample_streak_${dk}`, type: M.MovementType.EXPENSE, amount: Math.round(6 + (i % 3) * 4),
        currencyCode: null, fxRateToPrimary: null, convertedToAmount: null,
        categoryId: i % 2 === 0 ? "cat_exp_food" : "cat_exp_transport", subcategory: "", accountId: "acc_cash", toAccountId: null,
        nature: M.ExpenseNature.NECESSARY, paymentMethod: M.PaymentMethod.CASH,
        dateKey: dk, description: i % 2 === 0 ? (en ? "Morning coffee & bakery" : "Desayuno y café") : (en ? "Local commute" : "Pasaje urbano"),
        note: "", tags: [], isRecurringInstance: false, recurringRuleId: null,
        createdAtMillis: Date.now() - i * 3600000
      });
    }

    const budgets = [
      { id: "sample_b_global", monthKey: curMk, categoryId: null, limitAmount: 1750, autoCarryover: true, alertThresholdPercent: 80 },
      { id: "sample_b_housing", monthKey: curMk, categoryId: "cat_exp_housing", limitAmount: 680, autoCarryover: true, alertThresholdPercent: 85 },
      { id: "sample_b_food", monthKey: curMk, categoryId: "cat_exp_food", limitAmount: 420, autoCarryover: true, alertThresholdPercent: 80 },
      { id: "sample_b_leisure", monthKey: curMk, categoryId: "cat_exp_leisure", limitAmount: 180, autoCarryover: false, alertThresholdPercent: 80 },
      { id: "sample_b_transport", monthKey: curMk, categoryId: "cat_exp_transport", limitAmount: 140, autoCarryover: false, alertThresholdPercent: 80 }
    ];

    const goals = [
      { id: "sample_g_emerg", title: en ? "Emergency Fund (3 months)" : "Fondo de Emergencia (3 meses)", targetAmount: 4200, currentAmount: 2800, deadlineDateKey: D.addMonths(todayKey, 6), linkedAccountId: "acc_savings", currencyCode: null, colorHex: 0xff10b981, iconKey: "shield", isDebtGoal: false },
      { id: "sample_g_trip", title: en ? "Summer Vacation" : "Viaje de Verano", targetAmount: 1600, currentAmount: 720, deadlineDateKey: D.addMonths(todayKey, 5), linkedAccountId: "acc_savings", currencyCode: null, colorHex: 0xff007bff, iconKey: "flight", isDebtGoal: false },
      { id: "sample_g_tech", title: en ? "Laptop Upgrade" : "Nueva Laptop de Trabajo", targetAmount: 1200, currentAmount: 950, deadlineDateKey: D.addMonths(todayKey, 2), linkedAccountId: "acc_wallet", currencyCode: null, colorHex: 0xff8b5cf6, iconKey: "laptop", isDebtGoal: false }
    ];

    const debts = [
      { id: "sample_d_auto", title: en ? "Auto Loan" : "Préstamo Vehículo", personName: en ? "Metro Bank" : "Banco Metro", kind: M.DebtKind.OWED_BY_ME, totalAmount: 3600, remainingAmount: 1950, annualInterestRate: 11.5, minimumMonthlyPayment: 165, dueDateKey: D.addMonths(todayKey, 12), currencyCode: null, isInUse: false, accountId: null, isSettled: false, note: "" },
      { id: "sample_d_card", title: en ? "Electronics Installments" : "Cuotas Tecnología", personName: en ? "Tech Store" : "Tienda Tech", kind: M.DebtKind.OWED_BY_ME, totalAmount: 900, remainingAmount: 420, annualInterestRate: 24.0, minimumMonthlyPayment: 65, dueDateKey: D.addMonths(todayKey, 7), currencyCode: null, isInUse: false, accountId: null, isSettled: false, note: "" },
      { id: "sample_d_friend", title: en ? "Shared trip loan" : "Préstamo viaje compartido", personName: "Carlos M.", kind: M.DebtKind.OWED_TO_ME, totalAmount: 250, remainingAmount: 150, annualInterestRate: 0, minimumMonthlyPayment: 50, dueDateKey: D.addMonths(todayKey, 2), currencyCode: null, isInUse: false, accountId: null, isSettled: false, note: "" }
    ];

    const nextM = D.nextMonthKey(curMk);
    const nY = Math.floor(nextM / 100), nMo = nextM % 100;
    const recurringRules = [
      { id: "rule_salary", title: en ? "Monthly salary" : "Salario mensual", type: M.MovementType.INCOME, amount: 2200, currencyCode: null, categoryId: "cat_inc_salary", subcategory: "", accountId: "acc_bank", toAccountId: null, nature: M.ExpenseNature.NECESSARY, paymentMethod: M.PaymentMethod.TRANSFER, frequency: M.RecurringFrequency.MONTHLY, anchorDayOfMonth: 1, nextDueDateKey: D.toDateKey(nY, nMo, 1), lastGeneratedDateKey: D.toDateKey(Math.floor(curMk / 100), curMk % 100, 1), active: true, tags: [en ? "Fixed" : "Fijo"], note: "" },
      { id: "rule_rent", title: en ? "Apartment rent" : "Alquiler vivienda", type: M.MovementType.EXPENSE, amount: 640, currencyCode: null, categoryId: "cat_exp_housing", subcategory: "", accountId: "acc_bank", toAccountId: null, nature: M.ExpenseNature.NECESSARY, paymentMethod: M.PaymentMethod.TRANSFER, frequency: M.RecurringFrequency.MONTHLY, anchorDayOfMonth: 3, nextDueDateKey: D.toDateKey(nY, nMo, 3), lastGeneratedDateKey: D.toDateKey(Math.floor(curMk / 100), curMk % 100, 3), active: true, tags: [en ? "Fixed" : "Fijo", en ? "Home" : "Hogar"], note: "" },
      { id: "rule_subs", title: en ? "Streaming & cloud" : "Suscripciones digitales", type: M.MovementType.EXPENSE, amount: 24, currencyCode: null, categoryId: "cat_exp_subs", subcategory: "", accountId: "acc_card", toAccountId: null, nature: M.ExpenseNature.UNNECESSARY, paymentMethod: M.PaymentMethod.CREDIT_CARD, frequency: M.RecurringFrequency.MONTHLY, anchorDayOfMonth: 22, nextDueDateKey: D.toDateKey(nY, nMo, 22), lastGeneratedDateKey: null, active: true, tags: [en ? "Fixed" : "Fijo"], note: "" }
    ];

    s.initialSetupCompleted = true;
    return {
      schemaVersion: 4,
      settings: s,
      categories: M.defaultCategories(),
      accounts,
      movements,
      budgets,
      goals,
      debts,
      recurringRules,
      hasManualData: false
    };
  }

  // ---------- 100% Android v2 Compatible Backup Export / Import ----------
  function exportBackupJson(state) {
    const s = state.settings || M.defaultSettings();
    const nowMillis = Date.now();

    const fxRatesClean = {};
    Object.keys(s.fxRatesMap || {}).forEach((k) => {
      const v = Number(s.fxRatesMap[k]);
      if (v > 0 && Number.isFinite(v)) fxRatesClean[k] = v;
    });

    const androidPayload = {
      app: "FinanZen",
      version: 2,
      exportedAtMillis: nowMillis,
      categories: (state.categories || []).map((c, idx) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        iconKey: c.iconKey || "more",
        colorHex: Number(c.colorHex) || 0xff007bff,
        defaultNature: c.defaultNature || M.ExpenseNature.NECESSARY,
        sortOrder: Number.isFinite(Number(c.orderIndex)) ? Number(c.orderIndex) : idx,
        isCustom: Boolean(c.isCustom)
      })),
      accounts: (state.accounts || []).map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        initialBalance: F.round2(Number(a.initialBalance) || 0),
        colorHex: Number(a.colorHex) || 0xff007bff,
        iconKey: a.iconKey || "bank",
        creditLimit: F.round2(Number(a.creditLimit) || 0),
        cutoffDay: parseInt(a.cutoffDay, 10) || 20,
        paymentDueDay: parseInt(a.paymentDueDay, 10) || 5,
        currencyCode: parseOptionalId(a.currencyCode)
      })),
      movements: (state.movements || []).map((m) => {
        const obj = {
          id: m.id,
          type: m.type,
          amount: F.round2(Number(m.amount) || 0),
          dateKey: parseInt(m.dateKey, 10) || D.todayKey(),
          categoryId: m.categoryId,
          subcategory: m.subcategory || "",
          expenseNature: m.nature || M.ExpenseNature.NECESSARY,
          description: m.description || "",
          paymentMethod: m.paymentMethod || M.PaymentMethod.DEBIT_CARD,
          accountId: m.accountId,
          toAccountId: parseOptionalId(m.toAccountId),
          tags: Array.isArray(m.tags) ? m.tags : [],
          notes: m.note || "",
          recurringId: parseOptionalId(m.recurringRuleId),
          createdAtMillis: Number(m.createdAtMillis) || nowMillis,
          currencyCode: parseOptionalId(m.currencyCode)
        };
        if (Number(m.fxRateToPrimary) > 0) obj.fxRateToPrimary = Number(m.fxRateToPrimary);
        if (Number(m.convertedToAmount) > 0) obj.destinationAmount = F.round2(Number(m.convertedToAmount));
        return obj;
      }),
      recurringRules: (state.recurringRules || []).map((r) => ({
        id: r.id,
        type: r.type,
        amount: F.round2(Number(r.amount) || 0),
        categoryId: r.categoryId,
        subcategory: r.subcategory || "",
        expenseNature: r.nature || M.ExpenseNature.NECESSARY,
        description: r.title || "",
        paymentMethod: r.paymentMethod || M.PaymentMethod.TRANSFER,
        accountId: r.accountId,
        toAccountId: parseOptionalId(r.toAccountId),
        frequency: r.frequency || M.RecurringFrequency.MONTHLY,
        nextDueDateKey: parseInt(r.nextDueDateKey, 10) || D.todayKey(),
        anchorDay: Math.min(31, Math.max(1, parseInt(r.anchorDayOfMonth, 10) || D.dayOf(r.nextDueDateKey || D.todayKey()))),
        isPaused: !r.active,
        tags: Array.isArray(r.tags) ? r.tags : [],
        currencyCode: parseOptionalId(r.currencyCode)
      })),
      budgets: (state.budgets || []).map((b) => ({
        id: b.id,
        monthKey: parseInt(b.monthKey, 10) || D.currentMonthKey(),
        categoryId: parseOptionalId(b.categoryId),
        limitAmount: F.round2(Number(b.limitAmount) || 0),
        autoCarryOver: Boolean(b.autoCarryover),
        alertThresholdPercent: Math.min(100, Math.max(50, parseInt(b.alertThresholdPercent || s.budgetAlertThresholdPct, 10) || 80))
      })),
      goals: (state.goals || []).map((g) => {
        const out = {
          id: g.id,
          name: g.title || "",
          targetAmount: F.round2(Number(g.targetAmount) || 0),
          savedAmount: F.round2(Number(g.currentAmount) || 0),
          deadlineDateKey: parseInt(g.deadlineDateKey, 10) || D.addMonths(D.todayKey(), 6),
          iconKey: g.iconKey || "savings",
          colorHex: Number(g.colorHex) || 0xff10b981,
          currencyCode: parseOptionalId(g.currencyCode),
          isDebtGoal: Boolean(g.isDebtGoal)
        };
        if (parseOptionalId(g.linkedAccountId)) out.linkedAccountId = parseOptionalId(g.linkedAccountId);
        return out;
      }),
      debts: (state.debts || []).map((d) => {
        const total = F.round2(Number(d.totalAmount) || 0);
        const rem = F.round2(Math.max(0, Number(d.remainingAmount) || 0));
        const paid = F.round2(Math.min(total, Math.max(0, total - rem)));
        return {
          id: d.id,
          kind: d.kind || M.DebtKind.OWED_BY_ME,
          personOrEntity: d.personName || d.title || "",
          description: d.title || "",
          totalAmount: total,
          paidAmount: paid,
          dueDateKey: parseInt(d.dueDateKey, 10) || D.addMonths(D.todayKey(), 6),
          currencyCode: parseOptionalId(d.currencyCode),
          isInUse: Boolean(d.isInUse),
          accountId: parseOptionalId(d.accountId),
          annualInterestRate: F.round2(Math.max(0, Number(d.annualInterestRate) || 0)),
          minimumPayment: F.round2(Math.max(0, Number(d.minimumMonthlyPayment) || 0))
        };
      }),
      settings: {
        userName: s.userName || "",
        hasCompletedInitialSetup: Boolean(s.initialSetupCompleted),
        hasSeenOnboarding: Boolean(s.onboardingCompleted),
        currencyCode: s.currencyCode || "USD",
        currencySymbol: s.currencySymbol || "$",
        dateFormat: s.dateFormat || "DMY",
        firstDayOfWeek: s.firstDayOfWeek || "MONDAY",
        themeMode: s.themeMode || "SYSTEM",
        privacyMode: Boolean(s.privacyMode),
        customTags: Array.isArray(s.customTags) ? s.customTags : [],
        language: s.language || "ES",
        dailyReminderEnabled: false,
        reminderHour: 20,
        reminderMinute: 0,
        debtReminderEnabled: false,
        debtReminderDaysBefore: 3,
        movementReminderEnabled: false,
        compactAmounts: Boolean(s.compactAmounts),
        manualCupPerUsd: Number(s.manualCupPerUsd) > 0 ? Number(s.manualCupPerUsd) : null,
        elToqueCupPerUsd: Number(s.elToqueCupPerUsd) > 0 ? Number(s.elToqueCupPerUsd) : null,
        elToqueLastUpdatedMillis: Number(s.elToqueLastUpdatedMillis) || 0,
        fxBaseCode: s.fxBaseCode || "USD",
        fxRatesMap: fxRatesClean,
        fxLastUpdatedMillis: Number(s.fxLastUpdatedMillis) || 0,
        fxSourceName: s.fxSourceName || "",
        selectedNvidiaModel: s.selectedNvidiaModel || M.DEFAULT_NVIDIA_MODEL_ID,
        biometricUnlockEnabled: false,
        weeklyAutoBackupEnabled: Boolean(s.autoBackupEnabled),
        encryptAutoBackup: true,
        budgetAlertsEnabled: true,
        salaryMode: s.salaryMode || M.SalaryScheduleMode.FIXED,
        salaryWeekdays: Array.isArray(s.salaryWeekdays) ? s.salaryWeekdays.slice().sort((a, b) => a - b) : [],
        salaryCustomLabel: s.salaryCustomLabel || "",
        screenshotProtectionEnabled: true,
        visualTheme: s.visualTheme || M.AppVisualTheme.DEFAULT
      }
    };

    return JSON.stringify(androidPayload, null, 2);
  }

  function parseBackupJson(rawText) {
    const clean = String(rawText || "").replace(/^[\uFEFF\uFFFE\u0000]+/, "").trim();
    const parsed = JSON.parse(clean);
    if (!parsed || typeof parsed !== "object") throw new Error("Invalid JSON backup");
    if (parsed.encrypted === true) {
      const err = new Error("ENCRYPTED_BACKUP");
      err.encryptedFormat = parsed.format || "";
      throw err;
    }
    // Support BOTH Android root format (v2) AND legacy Web { data: ... } envelope
    const payload = parsed.data && typeof parsed.data === "object" ? parsed.data : parsed;
    const isKnownFinanZen = String(parsed.app || "").toLowerCase() === "finanzen" ||
      Array.isArray(payload.movements) ||
      Array.isArray(payload.accounts) ||
      Array.isArray(payload.categories);

    if (!isKnownFinanZen) {
      throw new Error("El archivo no corresponde a un respaldo válido de FinanZen.");
    }

    const state = normalizeState(payload);
    const preview = {
      exportedAtMillis: Number(parsed.exportedAtMillis) || 0,
      version: parsed.version || (parsed.data ? "1.3.0-web" : 2),
      categoriesCount: state.categories.length,
      accountsCount: state.accounts.length,
      movementsCount: state.movements.length,
      recurringCount: state.recurringRules.length,
      budgetsCount: state.budgets.length,
      goalsCount: state.goals.length,
      debtsCount: state.debts.length
    };
    return { state, preview };
  }

  function mergeStates(current, imported) {
    const mergeById = (baseArr, extraArr) => {
      const map = new Map();
      (baseArr || []).forEach((x) => map.set(x.id, x));
      (extraArr || []).forEach((x) => { if (!map.has(x.id)) map.set(x.id, x); });
      return Array.from(map.values());
    };
    const mergedBudgets = [];
    const bIds = new Set();
    const bKeys = new Set();
    (current.budgets || []).forEach((b) => {
      mergedBudgets.push(b);
      bIds.add(b.id);
      bKeys.add(`${b.monthKey}::${b.categoryId || ""}`);
    });
    (imported.budgets || []).forEach((b) => {
      const k = `${b.monthKey}::${b.categoryId || ""}`;
      if (!bIds.has(b.id) && !bKeys.has(k)) {
        mergedBudgets.push(b);
        bIds.add(b.id);
        bKeys.add(k);
      }
    });

    return {
      schemaVersion: 4,
      settings: current.settings,
      categories: mergeById(current.categories, imported.categories),
      accounts: mergeById(current.accounts, imported.accounts),
      movements: mergeById(current.movements, imported.movements),
      budgets: mergedBudgets,
      goals: mergeById(current.goals, imported.goals),
      debts: mergeById(current.debts, imported.debts),
      recurringRules: mergeById(current.recurringRules, imported.recurringRules),
      hasManualData: true
    };
  }

  function csvSafeCell(v) {
    let s = String(v === null || v === undefined ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  }

  function exportMovementsCsv(state, movementsSubset) {
    const movs = movementsSubset || state.movements || [];
    const cats = {}; (state.categories || []).forEach((c) => { cats[c.id] = c; });
    const accs = {}; (state.accounts || []).forEach((a) => { accs[a.id] = a; });
    const lang = state.settings.language || "ES";
    const s = I.stringsFor(lang);

    const header = ["Date", "Type", "Amount", "Currency", "PrimaryAmount", "PrimaryCurrency", "Category", "Subcategory", "Classification", "Description", "PaymentMethod", "Account", "DestinationAccount", "Tags", "Notes"];
    const rows = movs.map((m) => [
      D.toIsoDate(m.dateKey),
      (s.movTypes && s.movTypes[m.type]) || m.type,
      F.round2(m.amount),
      F.effectiveCurrencyCode(m.currencyCode || (accs[m.accountId] && accs[m.accountId].currencyCode), state.settings),
      FZ.Calc.movementAmountInPrimary(m, state.settings),
      state.settings.currencyCode,
      cats[m.categoryId] ? I.categoryDisplayName(cats[m.categoryId], lang) : m.categoryId,
      m.subcategory || "",
      m.type === M.MovementType.EXPENSE ? ((s.naturesShort && s.naturesShort[m.nature]) || m.nature) : "-",
      m.description || "",
      (s.paymentMethods && s.paymentMethods[m.paymentMethod]) || m.paymentMethod,
      accs[m.accountId] ? I.accountDisplayName(accs[m.accountId], lang) : m.accountId,
      m.toAccountId && accs[m.toAccountId] ? I.accountDisplayName(accs[m.toAccountId], lang) : "",
      (m.tags || []).join("; "),
      m.note || ""
    ].map(csvSafeCell).join(","));

    return "\uFEFF" + [header.map(csvSafeCell).join(","), ...rows].join("\n");
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  }

  // ---------- Live FX Rates Fetch (CORS-enabled public providers) ----------
  async function fetchLiveFxRates(baseCode) {
    const base = String(baseCode || "USD").toUpperCase();
    const providers = [
      {
        name: "open.er-api.com",
        url: `https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`,
        extract: (j) => (j && j.result === "success" && j.rates) ? j.rates : null
      },
      {
        name: "frankfurter.dev",
        url: `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}`,
        extract: (j) => (j && j.rates) ? Object.assign({ [base]: 1.0 }, j.rates) : null
      }
    ];

    for (let i = 0; i < providers.length; i++) {
      const p = providers[i];
      try {
        const res = await fetch(p.url, { mode: "cors", cache: "no-store" });
        if (!res.ok) continue;
        const json = await res.json();
        const rates = p.extract(json);
        if (rates) {
          return {
            ok: true,
            baseCode: base,
            rates,
            sourceName: p.name,
            updatedAtMillis: Date.now()
          };
        }
      } catch (_) {}
    }
    return { ok: false, error: "Network or CORS unavailable" };
  }

  async function fetchElToqueCupRate() {
    try {
      const res = await fetch("https://tasas.eltoque.com/v1/trmi", { mode: "cors", cache: "no-store" });
      if (!res.ok) return { ok: false, corsBlocked: true };
      const json = await res.json();
      const usd = json && json.tasas && Number(json.tasas.USD);
      if (usd > 10) return { ok: true, cupPerUsd: usd };
    } catch (_) {}
    return { ok: false, corsBlocked: true };
  }

  // ---------- AI Assistant Chat (NVIDIA NIM + Local Smart Fallback) ----------
  function loadAiHistory() {
    try {
      const raw = global.localStorage.getItem(LS_KEYS.AI_CHAT);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveAiHistory(arr) {
    try {
      global.localStorage.setItem(LS_KEYS.AI_CHAT, JSON.stringify((arr || []).slice(-30)));
    } catch (_) {}
  }

  async function askAiAdvisor(userPrompt, state) {
    const s = state.settings;
    const key = String(s.userNvidiaApiKey || "").trim();
    const model = s.selectedNvidiaModel || M.DEFAULT_NVIDIA_MODEL_ID;
    const ctx = FZ.Calc.buildAiFinancialContext(state);

    if (key) {
      try {
        const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: "system",
                content: `You are FinanZen Financial Advisor. Reply concisely in language "${s.language}". Never invent numbers; use this snapshot:\n${ctx}`
              },
              { role: "user", content: userPrompt }
            ],
            temperature: 0.35,
            max_tokens: 450
          })
        });
        if (res.ok) {
          const data = await res.json();
          const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
          if (text) return { ok: true, source: model, text: text.trim() };
        }
      } catch (_) {}
    }

    return {
      ok: true,
      source: "FinanZen Local Engine",
      text: FZ.Calc.localSmartAiReply(userPrompt, state)
    };
  }

  FZ.Storage = {
    LS_KEYS,
    hashPin,
    verifyPin,
    isEncryptedBackup,
    getEncryptedBackupFormat,
    encryptBackupJson,
    decryptBackupJson,
    createEmptyState,
    normalizeState,
    loadState,
    saveState,
    saveManualAutoBackupSnapshot,
    loadAutoBackupSnapshot,
    ensureCurrentMonthBudgetsCarryOver,
    materializeRecurringRules,
    generate12MonthsSample,
    exportBackupJson,
    parseBackupJson,
    mergeStates,
    exportMovementsCsv,
    triggerDownload,
    fetchLiveFxRates,
    fetchElToqueCupRate,
    loadAiHistory,
    saveAiHistory,
    askAiAdvisor
  };
})(window);
