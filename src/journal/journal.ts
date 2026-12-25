// The field journal: one picture for each page.
import type { Entry, Store } from './store.ts';

export interface Kept extends Entry { /** For an <img>. */ url: string }

export class Journal {
  /** Something in it has changed. */
  onChange: () => void = () => {};
  private readonly store: Store;
  private kept = new Map<string, Kept>();
  /** The visitor's own pages, while the guide uses the journal to show how it works. */
  private own: Map<string, Kept> | null = null;

  constructor(store: Store) {
    this.store = store;
  }

  /** Reads what is there from earlier visits. What has been kept in the meantime stays. */
  async load(): Promise<void> {
    const pages = this.own ?? this.kept;
    for (const e of await this.store.all()) if (!pages.has(e.page)) pages.set(e.page, { ...e, url: URL.createObjectURL(e.picture) });
    this.onChange();
  }

  get(page: string): Kept | undefined { return this.kept.get(page); }
  has(page: string): boolean { return this.kept.has(page); }
  get count(): number { return this.kept.size; }

  /** Puts a picture on its page, in place of the one before. False if the browser can't keep it beyond this visit. */
  async keep(e: Entry): Promise<boolean> {
    const before = this.kept.get(e.page);
    this.kept.set(e.page, { ...e, url: URL.createObjectURL(e.picture) });
    if (before) URL.revokeObjectURL(before.url);
    this.onChange();
    return this.own ? true : this.store.put(e);
  }

  async clear(): Promise<void> {
    this.empty();
    await this.store.clear();
  }

  private empty(): void {
    for (const { url } of this.kept.values()) URL.revokeObjectURL(url);
    this.kept.clear();
    this.onChange();
  }

  /** An empty journal for the guided walk. Nothing that happens to it is kept. */
  lend(): void {
    if (this.own) return;
    this.own = this.kept;
    this.kept = new Map();
    this.onChange();
  }

  giveBack(): void {
    if (!this.own) return;
    this.empty();
    this.kept = this.own;
    this.own = null;
    this.onChange();
  }
}
