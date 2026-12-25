// The local helper. Run it on your laptop:
//
//   node christmas-tree/server.mjs
//
// It serves the page at http://localhost:5178 and turns ornament photos into
// recipes by asking the Claude Code you are already signed in to.
// Only this laptop can reach it. Camera video is never sent here.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { extname, join, normalize, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.PORT) || 5178, HERE = dirname(fileURLToPath(import.meta.url)), ROOT = dirname(HERE);
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };

const SHAPES = ["sphere", "box", "cylinder", "cone", "capsule", "torus", "star", "heart", "gem", "lathe", "bow", "rose"];
const FINISHES = ["pearl", "mirror", "mercury", "glitter", "bubble", "gold", "silver", "velvet", "gloss", "matte"];
const three = { type: "array", items: { type: "number" }, minItems: 3, maxItems: 3 };
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["name", "weight", "cap", "parts"],
  properties: {
    name: { type: "string" }, weight: { type: "number" }, cap: { enum: ["gold", "silver", "none"] },
    parts: { type: "array", minItems: 1, maxItems: 40, items: {
      type: "object", additionalProperties: false, required: ["shape", "position", "size", "rotation", "color", "finish", "soft"],
      properties: { shape: { enum: SHAPES }, position: three, size: three, rotation: three, color: { type: "string" }, finish: { enum: FINISHES }, soft: { type: "boolean" }, profile: { type: "array", items: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } } },
    } },
  },
};
const PROMPT = `This is a photo of a Christmas ornament or an object to turn into one. Design a new 3D ornament inspired by it: keep what makes it recognisable (silhouette, main colours, materials, one or two charming details). Ignore the background, hands, tree and any text in the photo.

Build it from parts. Units: the whole ornament fits roughly -1..1 on each axis. +y is up, +z faces the viewer.
- size is the full width, height and depth of the part before rotation. rotation is in degrees, order XYZ.
- sphere (squash it with size for ellipsoids), box (rounded), cylinder and cone (axis y, cone points up), capsule (axis y), torus (flat ring facing +z; size x = outer diameter), star and heart (flat, facing +z), gem (faceted), bow, rose.
- lathe is a turned shape for blown-glass finials, bells, bulbs and drops: give profile as 5 to 20 [radius, y] points from bottom to top, position [0,0,0], size [1,1,1].
- finish: pearl, mirror (shiny coloured glass), mercury (aged silvered glass), glitter, bubble (iridescent clear glass), gold, silver, velvet, gloss (painted), matte (paper, dough, wood).
- soft: true melts neighbouring parts of the same finish into one smooth clay-like form. Use it for bodies, heads, limbs and icing. Use false for glass, eyes, buttons, trims and anything crisp.
- small surface details must stick out slightly beyond the body so they are visible.
- color is #rrggbb, the true colour of the material without highlights or shadows.
- weight is 0.1 (feather) to 1 (heavy glass). cap is the metal hanging cap: "none" when the ornament would not have one.
Use 3 to 30 parts. name: two or three plain words.`;

const cache = new Map();
let running = 0; const waiting = [];

function ask(media, data) {
  return new Promise((resolve, reject) => {
    // Use the Claude Code sign-in, not an API key that happens to be set.
    const env = { ...process.env }; delete env.ANTHROPIC_API_KEY;
    // --tools "" means Claude can look and answer, and nothing else: a photo
    // with text in it can't make it touch any file.
    const args = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--json-schema", JSON.stringify(SCHEMA)];
    const child = spawn("claude", args, { cwd: tmpdir(), env, stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = ""; const timer = setTimeout(() => { child.kill(); reject(new Error("Claude took longer than 3 minutes")); }, 180000);
    child.stdout.on("data", (d) => out += d); child.stderr.on("data", (d) => err += d);
    child.on("error", (e) => { clearTimeout(timer); reject(new Error(e.code === "ENOENT" ? "Claude Code isn't installed, or isn't on your PATH" : e.message)); });
    child.on("close", () => {
      clearTimeout(timer);
      const result = out.split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } }).find((m) => m.type === "result");
      if (result?.structured_output) return resolve(result.structured_output);
      reject(new Error(String(result?.result || err || "Claude gave no answer").slice(0, 300)));
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "image", source: { type: "base64", media_type: media, data } }, { type: "text", text: PROMPT }] } }) + "\n");
  });
}
async function queued(job) { // two at a time, so ten photos at once don't start ten Claudes
  if (running >= 2) await new Promise((r) => waiting.push(r));
  running++; try { return await job(); } finally { running--; waiting.shift()?.(); }
}
const send = (res, code, body) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };

createServer(async (req, res) => {
  try {
    // Refuse anything that isn't our own page talking to our own address.
    if (!HOSTS.includes(req.headers.host)) return send(res, 403, { error: "Wrong host" });
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path === "/api/health") return send(res, 200, { ok: true });
    if (path === "/api/ornament") {
      if (req.method !== "POST") return send(res, 405, { error: "POST only" });
      if (!HOSTS.some((h) => req.headers.origin === `http://${h}`)) return send(res, 403, { error: "Wrong origin" });
      let body = ""; for await (const c of req) { body += c; if (body.length > 6e6) return send(res, 413, { error: "Photo too large" }); }
      const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(JSON.parse(body).image ?? ""); if (!m) return send(res, 400, { error: "Not a photo" });
      const id = createHash("sha256").update(m[2]).digest("hex");
      if (!cache.has(id)) { const p = queued(() => ask(m[1], m[2])); cache.set(id, p); p.catch(() => cache.delete(id)); }
      return send(res, 200, await cache.get(id));
    }
    if (path === "/") { res.writeHead(302, { location: "/christmas-tree/" }); return res.end(); }
    // Static files: only this project and the shared three.js, nothing hidden.
    const file = normalize(join(ROOT, path.endsWith("/") ? path + "index.html" : path));
    const ok = [HERE + sep, join(ROOT, "art-gallery", "vendor") + sep].some((d) => file.startsWith(d)) && !file.split(sep).some((s) => s.startsWith(".") && file.indexOf(s) > ROOT.length);
    if (!ok) return send(res, 404, { error: "Not found" });
    const data = await readFile(file); res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-cache" }); res.end(data);
  } catch (e) { if (!res.headersSent) send(res, e.code === "ENOENT" || e.code === "EISDIR" ? 404 : 500, { error: e.message }); }
}).listen(PORT, "127.0.0.1", () => console.log(`\n  Tinsel is ready: http://localhost:${PORT}\n\n  Leave this window open while you decorate. Ctrl+C stops it.\n`));
