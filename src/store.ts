// Tiny key-value interface. Cloudflare KV namespaces already have this shape;
// on Node a JSON file per key is used (src/store-file.ts).
export interface KeyValue {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export class MemoryKV implements KeyValue {
  private m = new Map<string, string>();
  async get(key: string) {
    return this.m.get(key) ?? null;
  }
  async put(key: string, value: string) {
    this.m.set(key, value);
  }
}

export async function loadJson<T>(kv: KeyValue, key: string, fallback: T): Promise<T> {
  const raw = await kv.get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
