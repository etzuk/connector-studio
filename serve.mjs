// SPDX-License-Identifier: Apache-2.0
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const routes = new Map([
  ["/", ["index.html", "text/html"]],
  ["/app.css", ["app.css", "text/css"]],
  ["/app.js", ["app.js", "text/javascript"]],
]);
const server = createServer((req, res) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const route = routes.get(req.url);
  if (req.method !== "GET" || req.headers.host !== "127.0.0.1:8174" || !route) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader("Content-Type", route[1] + "; charset=utf-8");
  res.end(readFileSync("dist/" + route[0]));
});
server.listen(8174, "127.0.0.1", () =>
  console.log("Open http://127.0.0.1:8174/"),
);
