// Shared by the Puzzle Trail tests: a small local server for this copy of the Arcade, and the page's address.
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", "..");
const TRAIL = "2026-12-25-puzzle-trail-eight-friends.html";
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
exports.TRAIL = TRAIL;
// HOME_URL=http://localhost:8080/ (or any address) tests the trail as the home AppVerse serves it, which puts its own
// controller tag into every puzzle and has kids_apps at the top. The tests only read there: saves stay in the test browser.
exports.HOME = process.env.HOME_URL || "";
exports.serve = () => exports.HOME ? Promise.resolve({ s: { close() {} }, base: exports.HOME, trail: exports.HOME + "kids_apps/" + TRAIL }) : new Promise(done => {
  const s = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
    if (!f.startsWith(ROOT)) { r.writeHead(403); r.end(); return; }
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": T[path.extname(f)] || "application/octet-stream" }); r.end(e ? "" : b); });
  });
  s.listen(0, "127.0.0.1", () => { const base = `http://127.0.0.1:${s.address().port}/`; done({ s, base, trail: base + "cowork%20apps/kids_apps/" + TRAIL }); });
});
