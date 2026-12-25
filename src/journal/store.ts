// Where the pictures of the journal are kept: in a small database of this browser, and nowhere else.
import { pageOf } from './pages.ts';

const NAME = 'vilaluna', TABLE = 'journal', VERSION = 1;

export interface Entry {
  page: string;
  /** A JPEG. */
  picture: Blob;
  width: number; height: number;
  /** When it was taken, in milliseconds, and the hour in the canyon. */
  at: number; hour: number;
  /** In words: 'dusk', and 'in the Lowfen'. */
  time: string; where: string;
}
type Row = Omit<Entry, 'picture'> & { picture: ArrayBuffer };

const promised = <T>(r: IDBRequest<T>): Promise<T> => new Promise((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
const finished = (t: IDBTransaction): Promise<void> => new Promise((done, fail) => { t.oncomplete = () => done(); t.onerror = t.onabort = () => fail(t.error); });

/** Takes over a stored row if everything in it is sound. */
export const sound = (row: unknown): Entry | null => {
  const r = row as Partial<Row> | null, n = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi, words = (v: unknown) => (typeof v === 'string' ? v.slice(0, 60) : '');
  if (!r || typeof r !== 'object' || typeof r.page !== 'string' || !pageOf(r.page) || !(r.picture instanceof ArrayBuffer) || !r.picture.byteLength) return null;
  if (!n(r.width, 1, 1e4) || !n(r.height, 1, 1e4) || !n(r.at, 0, 1e14) || !n(r.hour, 0, 24)) return null;
  return { page: r.page, picture: new Blob([r.picture], { type: 'image/jpeg' }), width: r.width, height: r.height, at: r.at, hour: r.hour, time: words(r.time), where: words(r.where) };
};

/** `off`: neither reads nor writes anything. The same happens where the browser allows no database, as in some private windows. */
export class Store {
  private readonly off: boolean;
  private opened: Promise<IDBDatabase> | null = null;

  constructor(off: boolean) {
    this.off = off;
  }

  private get base(): Promise<IDBDatabase> {
    return (this.opened ??= new Promise((done, fail) => {
      const r = indexedDB.open(NAME, VERSION);
      r.onupgradeneeded = () => { r.result.createObjectStore(TABLE, { keyPath: 'page' }); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); this.opened = null; }; done(r.result); };
      r.onerror = () => fail(r.error);
    }));
  }

  async all(): Promise<Entry[]> {
    if (this.off) return [];
    try {
      const rows = await promised((await this.base).transaction(TABLE).objectStore(TABLE).getAll());
      return rows.flatMap((r: unknown) => sound(r) ?? []);
    } catch { return []; }
  }

  /** False if there is no room for it, or no database. */
  async put(e: Entry): Promise<boolean> {
    if (this.off) return true;
    try {
      // Some versions of Safari can't keep a Blob, but all of them keep its bytes.
      const row: Row = { ...e, picture: await e.picture.arrayBuffer() }, t = (await this.base).transaction(TABLE, 'readwrite');
      t.objectStore(TABLE).put(row);
      await finished(t);
      return true;
    } catch { return false; }
  }

  async clear(): Promise<void> {
    if (this.off) return;
    try {
      const t = (await this.base).transaction(TABLE, 'readwrite');
      t.objectStore(TABLE).clear();
      await finished(t);
    } catch { /* there was nothing to clear */ }
  }
}
