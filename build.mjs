// SPDX-License-Identifier: Apache-2.0
import { build } from "esbuild";
import { writeFileSync, mkdirSync } from "node:fs";
const out = process.argv[2] || "dist";
mkdirSync(out, { recursive: true });
await build({
  entryPoints: ["src/entry.jsx"],
  bundle: true,
  jsx: "automatic",
  minify: true,
  legalComments: "inline",
  outfile: out + "/app.js",
  loader: { ".tf": "text" },
});
writeFileSync(
  out + "/index.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'"><title>Connector Studio · Connector pilot</title><link rel="stylesheet" href="./app.css"><div id="root"></div><script src="./app.js"></script></html>`,
);
