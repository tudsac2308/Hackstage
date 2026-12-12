// Minimal types for archiver v8 (ships no .d.ts; @types/archiver targets v6).
declare module "archiver" {
  import { Transform } from "node:stream";

  interface EntryData {
    name: string;
  }

  export class ZipArchive extends Transform {
    constructor(options?: { zlib?: { level?: number } });
    file(path: string, data: EntryData): this;
    append(source: string | Buffer | NodeJS.ReadableStream, data: EntryData): this;
    finalize(): Promise<void>;
    pointer(): number;
  }
}
