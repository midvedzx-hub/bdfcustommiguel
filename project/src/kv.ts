// พื้นที่เก็บข้อมูลของเกม: เก็บจริงใน IndexedDB (จุได้เป็นร้อย MB ถึงหลาย GB ตามพื้นที่ว่างของเครื่อง)
// แต่ใช้งานแบบ localStorage (อ่าน/เขียนทันที ไม่ต้อง await) จึงใช้แทน localStorage ได้ทุกที่
// - เปิดเกมครั้งแรกจะย้ายข้อมูลเดิมจาก localStorage เข้ามาเอง (ย้ายครบแล้วจึงลบของเดิมออกให้พื้นที่ 5MB ว่าง)
// - ถ้าเบราว์เซอร์ใช้ IndexedDB ไม่ได้ (เช่น โหมดส่วนตัวบางรุ่น) จะถอยกลับไปใช้ localStorage แบบเดิมอัตโนมัติ
type Mode = "idb" | "ls";

const DB_NAME = "cbf-kv";
const STORE = "kv";
const MIGRATED_FLAG = "cbf_kv_migrated";
const FALLBACK_LIMIT = 5 * 1024 * 1024;

let mode: Mode = "ls";
let db: IDBDatabase | null = null;
const mem = new Map<string, string>();
let usedBytes = 0; // ≈ ไบต์ที่ใช้ (ตัวอักษร x2)
let limitBytes = FALLBACK_LIMIT;
let writeError = false;

const sizeOf = (k: string, v: string) => (k.length + v.length) * 2;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("เปิด IndexedDB ไม่ได้"));
    req.onblocked = () => reject(new Error("IndexedDB ถูกบล็อก"));
  });
}

function readAll(d: IDBDatabase): Promise<Map<string, string>> {
  return new Promise((resolve, reject) => {
    const out = new Map<string, string>();
    const tx = d.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (c) { if (typeof c.value === "string") out.set(String(c.key), c.value); c.continue(); }
    };
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error ?? new Error("อ่านข้อมูลไม่ได้"));
    tx.onabort = () => reject(tx.error ?? new Error("อ่านข้อมูลไม่ได้"));
  });
}

function putMany(d: IDBDatabase, entries: [string, string][]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, "readwrite");
    const st = tx.objectStore(STORE);
    entries.forEach(([k, v]) => st.put(v, k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("บันทึกไม่ได้"));
    tx.onabort = () => reject(tx.error ?? new Error("บันทึกไม่ได้"));
  });
}

function idbWrite(fn: (st: IDBObjectStore) => void) {
  if (!db) return;
  try {
    const tx = db.transaction(STORE, "readwrite");
    fn(tx.objectStore(STORE));
    tx.onerror = () => { writeError = true; console.error("kv: เขียน IndexedDB ไม่สำเร็จ", tx.error); };
    tx.onabort = () => { writeError = true; console.error("kv: เขียน IndexedDB ถูกยกเลิก", tx.error); };
  } catch (e) { writeError = true; console.error("kv: เขียน IndexedDB ไม่ได้", e); }
}

async function refreshLimit() {
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.quota && est.quota > 0) limitBytes = Math.max(FALLBACK_LIMIT, Math.floor(est.quota * 0.7)); // ใช้ได้ไม่เกิน 70% ของโควตา เหลือที่ให้เบราว์เซอร์
    else limitBytes = 200 * 1024 * 1024;
  } catch { limitBytes = 200 * 1024 * 1024; }
}

// เรียกครั้งเดียวก่อนเริ่มเกม (main.tsx) — โหลดข้อมูลทั้งหมดเข้าหน่วยความจำ + ย้ายของเดิมจาก localStorage
export async function initKv(): Promise<void> {
  try {
    if (typeof indexedDB === "undefined") throw new Error("ไม่มี IndexedDB");
    const d = await openDb();
    const all = await readAll(d);

    // ย้ายข้อมูลเดิมจาก localStorage (ครั้งแรกครั้งเดียว) — ข้อมูลที่อยู่ใน IndexedDB แล้วถือว่าใหม่กว่า ไม่ทับ
    let toMove: [string, string][] = [];
    let alreadyMigrated = false;
    try { alreadyMigrated = localStorage.getItem(MIGRATED_FLAG) === "1"; } catch { /* ignore */ }
    if (!alreadyMigrated) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k === MIGRATED_FLAG) continue;
          const v = localStorage.getItem(k);
          if (v !== null && !all.has(k)) toMove.push([k, v]);
        }
      } catch { toMove = []; }
      if (toMove.length > 0) await putMany(d, toMove); // รอให้เขียนเสร็จจริงก่อนค่อยลบของเดิม
      // ตรวจว่าเขียนครบจริง ก่อนลบของเดิม
      const verify = await readAll(d);
      const ok = toMove.every(([k, v]) => verify.get(k) === v);
      if (!ok) throw new Error("ย้ายข้อมูลไม่ครบ");
      verify.forEach((v, k) => all.set(k, v));
      try {
        toMove.forEach(([k]) => localStorage.removeItem(k));
        localStorage.setItem(MIGRATED_FLAG, "1");
      } catch { /* ถ้าลบไม่ได้ก็ไม่เป็นไร ข้อมูลอยู่ครบสองที่ */ }
    }

    all.forEach((v, k) => { mem.set(k, v); usedBytes += sizeOf(k, v); });
    db = d;
    mode = "idb";
    await refreshLimit();
    // ขอให้เบราว์เซอร์เก็บแบบถาวร ลดโอกาสโดนล้างเองตอนพื้นที่เครื่องน้อย (เงียบ ๆ)
    try { void navigator.storage?.persist?.(); } catch { /* ignore */ }
  } catch (e) {
    console.warn("kv: ใช้ localStorage แทน", e);
    mode = "ls";
    db = null;
    mem.clear();
    usedBytes = 0;
    limitBytes = FALLBACK_LIMIT;
  }
}

function quotaError() {
  return new DOMException("พื้นที่เก็บข้อมูลเต็ม", "QuotaExceededError");
}

export const kv = {
  getItem(k: string): string | null {
    if (mode === "ls") return localStorage.getItem(k);
    return mem.has(k) ? (mem.get(k) as string) : null;
  },
  setItem(k: string, value: string): void {
    const v = String(value);
    if (mode === "ls") { localStorage.setItem(k, v); return; }
    const old = mem.get(k);
    const delta = sizeOf(k, v) - (old !== undefined ? sizeOf(k, old) : 0);
    if (delta > 0 && usedBytes + delta > limitBytes) throw quotaError();
    mem.set(k, v);
    usedBytes += delta;
    idbWrite(st => { st.put(v, k); });
  },
  removeItem(k: string): void {
    if (mode === "ls") { localStorage.removeItem(k); return; }
    const old = mem.get(k);
    if (old === undefined) return;
    mem.delete(k);
    usedBytes -= sizeOf(k, old);
    idbWrite(st => { st.delete(k); });
  },
  key(i: number): string | null {
    if (mode === "ls") return localStorage.key(i);
    return Array.from(mem.keys())[i] ?? null;
  },
  get length(): number {
    return mode === "ls" ? localStorage.length : mem.size;
  },
  keys(): string[] {
    if (mode === "ls") { const out: string[] = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) out.push(k); } return out; }
    return Array.from(mem.keys());
  },
};

export const kvMode = (): Mode => mode;
export const kvLimitBytes = (): number => (mode === "idb" ? limitBytes : FALLBACK_LIMIT);
export const kvUsedBytes = (): number => usedBytes;
export const kvHadWriteError = (): boolean => writeError;
