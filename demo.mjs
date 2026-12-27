// SPDX-License-Identifier: Apache-2.0
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { generate, hash, defaults } from "./src/studio/compiler.js";
import { parseBlueprint, sampleText } from "./src/studio/import.js";
import { parseDemo } from "./src/demo-policy.js";
import assert from "node:assert/strict";
export function sample(quota = 20) {
  const source = parseBlueprint(sampleText),
    config = defaults(source);
  for (const [i, reason] of ["Necessary aggregate", "Generic link"].entries())
    Object.assign(config.operations[0].fields[i], {
      classes: ["Public"],
      reason,
      allow: true,
    });
  config.quota = quota;
  return generate({ source, config, id: 1 }).files;
}
export async function connect(path, pin) {
  const client = new Client({ name: "demo-probe", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("server.mjs", import.meta.url)), path, pin],
    }),
  );
  return client;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = process.argv[2]
    ? resolve(process.argv[2])
    : mkdtempSync(tmpdir() + "/sample-") + "/policy.json";
  if (!process.argv[2])
    writeFileSync(path, sample()["policy.json"], { mode: 0o600 });
  const text = readFileSync(path, "utf8");
  const { leaves } = parseDemo(text);
  const client = await connect(path, hash(text));
  try {
    assert.equal((await client.listTools()).tools.length, 1);
    const allowed = await client.callTool({
      name: "weekly_sales",
      arguments: {},
    });
    assert.deepEqual(
      Object.keys(allowed.structuredContent).sort(),
      leaves.map((f) => f.path.slice(2)).sort(),
    );
    assert.equal(
      (
        await client.callTool({
          name: "weekly_sales",
          arguments: { tenant: "other" },
        })
      ).isError,
      true,
    );
    console.log(
      "Synthetic MCP response",
      allowed.structuredContent,
      "\nTenant override denied. Demo pin",
      hash(text),
    );
  } finally {
    await client.close();
  }
}
