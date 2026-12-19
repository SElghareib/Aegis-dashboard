import { createServer, request as proxyRequest } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const root = resolve("..", "out");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };

createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url || "/", "http://localhost");
    const pathname = decodeURIComponent(requestUrl.pathname);

    // Mirror the Docker nginx routes so same-origin browser requests reach FastAPI.
    if (requestUrl.pathname.startsWith("/api/") || requestUrl.pathname.startsWith("/health/")) {
      const upstream = proxyRequest(
        {
          hostname: "127.0.0.1",
          port: 8000,
          path: `${requestUrl.pathname}${requestUrl.search}`,
          method: request.method,
          headers: { ...request.headers, host: "127.0.0.1:8000" },
        },
        upstreamResponse => {
          response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
          upstreamResponse.pipe(response);
        },
      );

      upstream.on("error", error => {
        console.error("Aegis API proxy failed:", error);
        if (response.headersSent) {
          response.destroy(error);
          return;
        }
        response.writeHead(502, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ detail: "Aegis API is unavailable." }));
      });
      request.pipe(upstream);
      return;
    }

    let file = join(root, pathname);
    if (!file.startsWith(root)) throw new Error("Invalid path");
    try {
      if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    } catch {
      file = join(root, "index.html");
    }
    const body = await readFile(file);
    response.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
}).listen(3000, "0.0.0.0");
