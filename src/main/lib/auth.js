'use strict';

const crypto = require('node:crypto');

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const MAX_ATTEMPTS = 5;
const LOCK_MS = 60 * 1000;

function validatePasswordPolicy(password) {
  if (typeof password !== 'string') return '密码格式不正确';
  if (password.length < 8) return '管理员密码至少需要 8 位字符';
  if (password.length > 64) return '管理员密码不能超过 64 位字符';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return '管理员密码需同时包含字母和数字';
  return null;
}

function hashPassword(password) {
  const policyError = validatePasswordPolicy(password);
  if (policyError) throw new Error(policyError);
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, KEY_LEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
  // Bound work factors to avoid pathological stored values.
  if (N < 1024 || N > 1 << 20 || r < 1 || r > 32 || p < 1 || p > 16) return false;
  try {
    const salt = Buffer.from(parts[4], 'base64');
    const expected = Buffer.from(parts[5], 'base64');
    const actual = crypto.scryptSync(password, salt, expected.length, { N, r, p, maxmem: 128 * 1024 * 1024 });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

class AuthGuard {
  constructor({ maxAttempts = MAX_ATTEMPTS, lockMs = LOCK_MS, now = () => Date.now() } = {}) {
    this.maxAttempts = maxAttempts;
    this.lockMs = lockMs;
    this.now = now;
    this.failures = 0;
    this.lockedUntil = 0;
  }

  state() {
    const now = this.now();
    if (this.lockedUntil && now >= this.lockedUntil) {
      this.lockedUntil = 0;
      this.failures = 0;
    }
    const locked = this.lockedUntil > now;
    return {
      locked,
      lockSeconds: locked ? Math.ceil((this.lockedUntil - now) / 1000) : 0,
      attemptsLeft: locked ? 0 : Math.max(0, this.maxAttempts - this.failures)
    };
  }

  canAttempt() {
    return !this.state().locked;
  }

  recordFailure() {
    const now = this.now();
    if (this.lockedUntil && now >= this.lockedUntil) {
      this.lockedUntil = 0;
      this.failures = 0;
    }
    this.failures += 1;
    if (this.failures >= this.maxAttempts) {
      this.lockedUntil = now + this.lockMs;
      return { locked: true, lockSeconds: Math.ceil(this.lockMs / 1000), attemptsLeft: 0 };
    }
    return { locked: false, lockSeconds: 0, attemptsLeft: this.maxAttempts - this.failures };
  }

  recordSuccess() {
    this.failures = 0;
    this.lockedUntil = 0;
  }
}

module.exports = {
  MAX_ATTEMPTS,
  LOCK_MS,
  validatePasswordPolicy,
  hashPassword,
  verifyPassword,
  AuthGuard
};
