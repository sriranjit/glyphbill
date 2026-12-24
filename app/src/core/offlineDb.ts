import Dexie, { type Table } from 'dexie';

export interface QueuedMutation {
  id?: number;
  clientRequestId: string;
  rpcName: 'create_bill_atomic' | 'record_payment_atomic' | 'update_item_work_status';
  payload: Record<string, unknown>;
  createdAt: string;
  lastError?: string;
}

export interface CacheEntry {
  key: string;
  data: unknown;
  updatedAt: number;
}

class GlyphBillOfflineDB extends Dexie {
  cache!: Table<CacheEntry, string>;
  queue!: Table<QueuedMutation, number>;

  constructor() {
    super('GlyphBillOfflineDB');
    this.version(1).stores({
      cache: 'key, updatedAt',
      queue: '++id, clientRequestId, rpcName, createdAt',
    });
  }
}

export const offlineDb = new GlyphBillOfflineDB();

export async function cacheSet(key: string, data: unknown): Promise<void> {
  try {
    await offlineDb.cache.put({ key, data, updatedAt: Date.now() });
  } catch {
    // ignore private-browsing storage quota issues
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const row = await offlineDb.cache.get(key);
    return row ? (row.data as T) : null;
  } catch {
    return null;
  }
}

export async function enqueueMutation(m: Omit<QueuedMutation, 'id' | 'createdAt'>): Promise<void> {
  await offlineDb.queue.add({ ...m, createdAt: new Date().toISOString() });
}

export async function getPendingQueueCount(): Promise<number> {
  try {
    return await offlineDb.queue.count();
  } catch {
    return 0;
  }
}
