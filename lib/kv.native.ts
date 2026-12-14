import Storage from "expo-sqlite/kv-store";
import type { KV } from "./kv";

export type { KV } from "./kv";

/** SQLite-backed key-value store (drop-in for AsyncStorage). */
export const kv: KV = {
  getItem: (key) => Storage.getItem(key),
  setItem: (key, value) => Storage.setItem(key, value),
  removeItem: async (key) => {
    await Storage.removeItem(key);
  },
};
