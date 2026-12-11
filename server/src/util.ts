import crypto from 'node:crypto';
import type { Color } from '@shohmat/shared';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** Random URL-safe id (base62), default 10 chars (~59 bits). */
export function randomId(len = 10): string {
  const bytes = crypto.randomBytes(len * 2);
  let out = '';
  for (let i = 0; i < bytes.length && out.length < len; i++) {
    const b = bytes[i];
    if (b < 248) out += ALPHABET[b % 62]; // rejection sampling keeps it uniform
  }
  while (out.length < len) out += ALPHABET[crypto.randomInt(62)];
  return out;
}

export const ID_RE = /^[A-Za-z0-9_-]{4,32}$/;

/** Strip control / invisible formatting characters, collapse whitespace, cap length. */
export function cleanText(s: unknown, max = 64): string {
  if (typeof s !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const stripped = s.replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁩﻿]/g, ' ');
  const collapsed = stripped.replace(/\s+/g, ' ').trim();
  return Array.from(collapsed).slice(0, max).join('').trim();
}

export function opposite(c: Color): Color {
  return c === 'w' ? 'b' : 'w';
}

export const DAY_MS = 86_400_000;

export type Clock = () => number;
export const systemClock: Clock = () => Date.now();

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
