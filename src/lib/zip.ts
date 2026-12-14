import "server-only";

// A small streaming ZIP writer (Phase 6, "Download card (ZIP)"). No package:
// files are stored as they are (no compression; thumbnails, audio and images
// are already compressed), and each file is streamed from R2 straight into
// the download, so a large card never sits in memory.
//
// Format: PKWARE APPNOTE, "stored" entries with a data descriptor (flag bit 3)
// so the CRC and size are written after the data, and UTF-8 names (bit 11).
// No ZIP64: the caller keeps the total under ZIP_MAX_BYTES and the entry count
// under ZIP_MAX_FILES.
import * as zlib from "node:zlib";

export const ZIP_MAX_BYTES = 3.5 * 1024 ** 3; // below the 4 GB limit of plain ZIP
export const ZIP_MAX_FILES = 2000;

/** One file in the ZIP: bytes in memory, or a function that opens a stream (null when it cannot be read). */
export type ZipEntry = {
  name: string;
  date?: Date;
  body: Uint8Array | (() => Promise<ReadableStream<Uint8Array> | null>);
};

// CRC-32: Node's zlib.crc32 (Node 20.15 and later), with a table fallback.
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const nodeCrc = (zlib as unknown as { crc32?: (data: Uint8Array, value?: number) => number }).crc32;
function crc32(buf: Uint8Array, prev = 0): number {
  if (nodeCrc) return nodeCrc(buf, prev) >>> 0;
  let c = prev ^ 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ZIP times have no zone; written in India time (the team's zone, UTC+05:30, no daylight saving).
function dosTime(at: Date): { time: number; date: number } {
  const d = new Date(at.getTime() + 330 * 60_000);
  const y = Math.max(1980, d.getUTCFullYear());
  return {
    time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2),
    date: ((y - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  };
}

const FLAGS = 0x0808; // bit 3: sizes after the data; bit 11: UTF-8 names
const utf8 = new TextEncoder();

/** Replaces characters Windows and macOS refuse in file names; keeps folders ("a/b.txt"). */
export function safeZipName(path: string): string {
  return path.split("/").map((part) => part.replace(/[\\:*?"<>|\x00-\x1f]/g, "_").replace(/^\.+$/, "_").trim().slice(0, 120) || "_").join("/");
}

/**
 * The ZIP as a stream. Entries whose stream cannot be opened are skipped and
 * passed to `skipped`, which may return one more entry (a note listing them).
 * A failure in the middle of a file stops the download with an error, so a
 * broken file is never saved as if it were complete.
 */
export function zipStream(entries: ZipEntry[], skipped?: (names: string[]) => ZipEntry | null): ReadableStream<Uint8Array> {
  const central: Uint8Array[] = [];
  let offset = 0;
  let count = 0;
  const missing: string[] = [];

  async function* run(): AsyncGenerator<Uint8Array> {
    async function* one(e: ZipEntry): AsyncGenerator<Uint8Array> {
      let source: ReadableStream<Uint8Array> | null = null;
      if (typeof e.body === "function") {
        source = await e.body().catch(() => null);
        if (!source) { missing.push(e.name); return; }
      }
      const name = utf8.encode(e.name);
      const { time, date } = dosTime(e.date ?? new Date());
      const start = offset;

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, FLAGS, true);
      local.setUint16(8, 0, true); // stored
      local.setUint16(10, time, true);
      local.setUint16(12, date, true);
      // crc and sizes (14..25) stay 0: they follow in the data descriptor
      local.setUint16(26, name.length, true);
      local.setUint16(28, 0, true);
      yield new Uint8Array(local.buffer);
      yield name;
      offset += 30 + name.length;

      let crc = 0;
      let size = 0;
      if (e.body instanceof Uint8Array) {
        crc = crc32(e.body);
        size = e.body.length;
        if (size) yield e.body;
      } else if (source) {
        const reader = source.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value?.length) continue;
          crc = crc32(value, crc);
          size += value.length;
          yield value;
        }
      }
      offset += size;

      const desc = new DataView(new ArrayBuffer(16));
      desc.setUint32(0, 0x08074b50, true);
      desc.setUint32(4, crc, true);
      desc.setUint32(8, size, true);
      desc.setUint32(12, size, true);
      yield new Uint8Array(desc.buffer);
      offset += 16;

      const head = new DataView(new ArrayBuffer(46));
      head.setUint32(0, 0x02014b50, true);
      head.setUint16(4, 20, true);
      head.setUint16(6, 20, true);
      head.setUint16(8, FLAGS, true);
      head.setUint16(10, 0, true);
      head.setUint16(12, time, true);
      head.setUint16(14, date, true);
      head.setUint32(16, crc, true);
      head.setUint32(20, size, true);
      head.setUint32(24, size, true);
      head.setUint16(28, name.length, true);
      // extra, comment, disk, internal and external attributes stay 0
      head.setUint32(42, start, true);
      central.push(new Uint8Array(head.buffer), name);
      count++;
    }

    for (const e of entries) yield* one(e);
    if (missing.length && skipped) {
      const note = skipped(missing);
      if (note) yield* one(note);
    }

    const cdStart = offset;
    let cdSize = 0;
    for (const part of central) { cdSize += part.length; yield part; }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, count, true);
    end.setUint16(10, count, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, cdStart, true);
    yield new Uint8Array(end.buffer);
  }

  const it = run();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await it.next();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (err) {
        controller.error(err);
      }
    },
    async cancel() {
      await it.return(undefined);
    },
  });
}
