import { hashSessionToken, randomHex } from "./auth-crypto.ts";

export const normalizeResetCode = (value: string) => {
  const normalized = value.trim().toUpperCase();
  return normalized.match(/RESET-[A-F0-9]{4}(?:-[A-F0-9]{4}){3}/)?.[0] || normalized;
};

export const createResetCode = () => {
  const raw = randomHex(8).toUpperCase();
  return `RESET-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
};

export const hashResetCode = (value: string) => hashSessionToken(normalizeResetCode(value));
