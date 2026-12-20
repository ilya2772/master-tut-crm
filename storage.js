import { alignDemo } from "./clock.js?v=msk1";

// Keep the session separate from the shared, persistent demo data.
const sessionKey = "master-tut-active";
const legacyKey = "master-tut-pages-20270318-v22";
let revision = null;
let initialized = false;
const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("master-tut-pages", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("demo");
  request.onerror = () => reject(request.error);
  request.onsuccess = () => resolve(request.result);
});

async function snapshot() {
  const db = await database;
  return new Promise((resolve, reject) => {
    const read = db.transaction("demo").objectStore("demo").get("state");
    read.onerror = () => reject(read.error);
    read.onsuccess = () => resolve(read.result);
  });
}

async function commit(data) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("demo", "readwrite");
    const store = tx.objectStore("demo");
    const read = store.get("state");
    const next = crypto.randomUUID();
    tx.oncomplete = () => {
      revision = next;
      initialized = !!data;
      resolve();
    };
    tx.onabort = () =>
      reject(
        tx.error ||
          new Error("Демо изменилось в другой вкладке. Обновите страницу."),
      );
    read.onsuccess = () => {
      if ((read.result?.revision ?? null) !== revision) return tx.abort();
      store.put({ revision: next, data }, "state");
    };
  });
}
export async function save({ active, ...data }) {
  await commit(data);
  if (active) sessionStorage.setItem(sessionKey, active);
  else sessionStorage.removeItem(sessionKey);
}
export async function reset() {
  // Retain a revision so outdated tabs cannot resurrect a cleared demo.
  await commit(null);
  sessionStorage.removeItem(sessionKey);
  sessionStorage.removeItem(legacyKey);
}
async function sample() {
  const response = await fetch("./demo.json");
  if (!response.ok) throw new Error("Не удалось загрузить учебные данные.");
  return response.json();
}
export async function load() {
  const stored = await snapshot();
  revision = stored?.revision ?? null;
  initialized = !!stored?.data;
  const legacy = sessionStorage.getItem(legacyKey);
  if (!stored && legacy) {
    const bytes = Uint8Array.from(atob(legacy), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    const data = await new Response(stream).json();
    alignDemo(data, await sample());
    await save(data);
    sessionStorage.removeItem(legacyKey);
    return data;
  }
  sessionStorage.removeItem(legacyKey);
  if (stored?.data) {
    if (!stored.data.calendarStart) {
      alignDemo(stored.data, await sample());
      try {
        await commit(stored.data);
      } catch (error) {
        if ((await snapshot())?.revision !== revision) return load();
        throw error;
      }
    }
    return { ...stored.data, active: sessionStorage.getItem(sessionKey) };
  }
  sessionStorage.removeItem(sessionKey);
  const data = await sample();
  alignDemo(data, data);
  return {
    ...data,
    users: [],
    audit: [],
    profiles: {},
    active: null,
  };
}
export function logout() {
  sessionStorage.removeItem(sessionKey);
}

// Signing into an existing profile changes only this tab, not the shared revision.
export async function loginSession(data) {
  if (!initialized) return save(data);
  sessionStorage.setItem(sessionKey, data.active);
}
