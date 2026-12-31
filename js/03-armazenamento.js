/*
 * Armazenamento grande do navegador: questões importadas, editais, conversas e resumos.
 */
"use strict";

/** Leitura e gravação no IndexedDB, para o que é grande demais para o localStorage. */
const armazem = {
  open() {
    return new Promise((ok, er) => {
      const r = indexedDB.open("rfb-banco", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => er(r.error);
    });
  },
  async get(k) {
    try {
      const d = await this.open();
      return await new Promise((ok) => {
        const q = d.transaction("kv").objectStore("kv").get(k);
        q.onsuccess = () => ok(q.result);
        q.onerror = () => ok(undefined);
      });
    } catch (e) {
      return undefined;
    }
  },
  async set(k, v) {
    const d = await this.open();
    return new Promise((ok, er) => {
      const t = d.transaction("kv", "readwrite");
      t.objectStore("kv").put(v, k);
      t.oncomplete = () => ok();
      t.onerror = () => er(t.error);
    });
  },
};
