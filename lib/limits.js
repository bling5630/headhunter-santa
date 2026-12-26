// Three limits: per visitor, per day and at the same time.
import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Problem } from "./problem.js";

const MAX_VISITORS = 10000;

export function createLimits(settings, now = Date.now) {
  const salt = randomBytes(32);  // new at every start, so stored marks mean nothing elsewhere
  const visits = new Map();      // scrambled visitor -> times of their ads
  const file = path.join(settings.dataDir, "daily_count.json");
  let active = 0;

  const today = () => new Date(now()).toISOString().slice(0, 10);

  function readCount() {
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") { return 0; }
      throw error;
    }
    const saved = JSON.parse(text);
    if (!saved || typeof saved.day !== "string" || !Number.isInteger(saved.count) || saved.count < 0) {
      throw new Error("daily count file is damaged");
    }
    return saved.day === today() ? saved.count : 0;
  }

  function writeCount(count) {
    fs.mkdirSync(settings.dataDir, { recursive: true });
    const temporary = `${file}.new`;
    fs.writeFileSync(temporary, JSON.stringify({ day: today(), count }) + "\n");
    fs.renameSync(temporary, file); // the old count stays whole if this is interrupted
  }

  return {
    // Counts one ad before the AI is called. Returns a function that ends its turn.
    // If the daily count cannot be read or saved, nothing is allowed through.
    enter(visitor) {
      if (active >= settings.adsAtOnce) { throw new Problem("busy", 10); }

      const time = now();
      const key = createHmac("sha256", salt).update(visitor).digest("base64url");
      const recent = (visits.get(key) || []).filter((t) => time - t < settings.visitorWindowMs);
      if (recent.length >= settings.adsPerVisitor) {
        throw new Problem("too_many", Math.ceil((recent[0] + settings.visitorWindowMs - time) / 1000));
      }

      if (!visits.has(key) && visits.size >= MAX_VISITORS) {
        for (const [other, times] of visits) {
          if (time - times.at(-1) >= settings.visitorWindowMs) { visits.delete(other); }
        }
        if (visits.size >= MAX_VISITORS) { throw new Problem("busy", 60); }
      }

      const count = readCount();
      if (count >= settings.adsPerDay) { throw new Problem("daily_limit"); }
      writeCount(count + 1);

      visits.set(key, [...recent, time]);
      active += 1;
      let left = false;
      return () => {
        if (!left) { left = true; active -= 1; }
      };
    }
  };
}
