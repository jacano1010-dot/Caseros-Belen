// Servidor local sin dependencias para desarrollo.
// Reproduce las rutas /p/:slug y /c/:slug de vercel.json y sirve /admin/.
// Uso: npm run dev  →  http://localhost:4173

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT) || 4173;

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

function sendFile(res, file, status = 200) {
  fs.readFile(file, (error, data) => {
    if (error) {
      fs.readFile(path.join(root, "404.html"), (notFoundError, notFound) => {
        res.writeHead(404, { "Content-Type": types[".html"] });
        res.end(notFoundError ? "Not found" : notFound);
      });
      return;
    }
    res.writeHead(status, {
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(data);
  });
}

http
  .createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
      res.writeHead(400).end("Bad request");
      return;
    }

    if (/^\/(p|c)\/[^/]+\/?$/.test(pathname)) pathname = "/index.html";
    if (pathname.endsWith("/")) pathname += "index.html";

    const file = path.normalize(path.join(root, pathname));
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    sendFile(res, file);
  })
  .listen(port, () => {
    console.log(`Los Caseros de Belén · desarrollo en http://localhost:${port}`);
  });
