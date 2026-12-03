import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};
for (const [port, site] of [
  [4173, "apps/jobs"],
  [4174, "apps/ai"],
]) {
  const dir = path.join(root, ".local/previews", path.basename(site));
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const parts = decodeURIComponent(url.pathname).split("/");
      if (
        parts.some((p) => p.startsWith(".") || p.includes("\\")) ||
        url.pathname.endsWith(".php")
      ) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error:
              "Live services are not connected in this local design preview.",
          }),
        );
        return;
      }
      const file = path.resolve(
        dir,
        "." + (url.pathname === "/" ? "/index.html" : url.pathname),
      );
      if (!file.startsWith(dir + path.sep) || !(await stat(file)).isFile())
        throw Error("Not found");
      if (!mime[path.extname(file)]) throw Error("Not previewable");
      res.writeHead(200, {
        "Content-Type": mime[path.extname(file)],
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  server.listen(port, "127.0.0.1", () =>
    console.log(`${site}: http://127.0.0.1:${port}`),
  );
}
