/**
 * Small async key-value store for auth tokens and sync bookkeeping.
 * Web: localStorage. Native: see kv.native.ts (SQLite-backed).
 */
export interface KV {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const hasLS = () => typeof localStorage !== "undefined";

export const kv: KV = {
  async getItem(key) {
    return hasLS() ? localStorage.getItem(key) : null;
  },
  async setItem(key, value) {
    if (hasLS()) localStorage.setItem(key, value);
  },
  async removeItem(key) {
    if (hasLS()) localStorage.removeItem(key);
  },
};
