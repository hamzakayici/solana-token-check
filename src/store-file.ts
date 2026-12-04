import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { KeyValue } from "./store.js";

/** Stores each key as data/<key>.json. Used by the Node (polling) bot. */
export class FileKV implements KeyValue {
  constructor(private dir = "data") {}
  async get(key: string) {
    const f = join(this.dir, `${key}.json`);
    return existsSync(f) ? readFileSync(f, "utf8") : null;
  }
  async put(key: string, value: string) {
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(join(this.dir, `${key}.json`), value);
  }
}
