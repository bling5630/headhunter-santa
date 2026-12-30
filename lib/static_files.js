// Loads public/ into memory once. A request can only match a name in this
// list, so no address, however it is written, can reach another file.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8"
};

export function loadStaticFiles(publicDir) {
  const files = new Map();
  (function walk(dir, prefix) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) { continue; }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(full, `${prefix}${entry.name}/`); continue; }
      const type = TYPES[path.extname(entry.name)];
      if (!entry.isFile() || !type) { continue; } // links and unknown types are skipped
      const body = fs.readFileSync(full);
      const etag = `"${createHash("sha256").update(body).digest("base64url").slice(0, 22)}"`;
      files.set(prefix + entry.name, { body, type, etag });
    }
  })(publicDir, "/");
  files.set("/", files.get("/index.html"));
  return files;
}
