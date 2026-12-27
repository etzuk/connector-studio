// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { connect, sample } from "../demo.mjs";
import { bindDemo, parseDemo } from "../src/demo-policy.js";
import { parseBlueprint, sampleText } from "../src/studio/import.js";
import { generate, defaults, hash } from "../src/studio/compiler.js";
test("actual stdio discovery, projection, denial, quota, stale policy", async (t) => {
  const file = mkdtempSync(tmpdir() + "/mcp-test-") + "/policy.json";
  const text = sample(1)["policy.json"];
  writeFileSync(file, text);
  const client = await connect(file, hash(text));
  t.after(() => client.close());
  const tools = await client.listTools();
  assert.deepEqual(
    tools.tools.map((x) => x.name),
    ["weekly_sales"],
  );
  const call = (name = "weekly_sales", args = {}) =>
    client.callTool({ name, arguments: args });
  const denied = async (promise) =>
    assert.deepEqual(await promise, {
      isError: true,
      content: [{ type: "text", text: "Denied" }],
    });
  await denied(call("inventory_summary"));
  await denied(
    call("weekly_sales", { tenant: "other", _meta: { trace: "SECRET" } }),
  );
  const data = {
    totalSales: 4250,
    dashboardLink: "https://retail.example/dashboard",
  };
  assert.deepEqual(await call(), {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  });
  await denied(call());
  writeFileSync(file, sample(10)["policy.json"]);
  assert.deepEqual((await client.listTools()).tools, []);
  await denied(call());
});
test("unsupported policies, absent pin, PII and malicious schema input fail closed", () => {
  const text = sample()["policy.json"];
  assert.deepEqual(bindDemo(() => text).list(), []);
  for (const patch of [
    { audience: "Internal" },
    { scope: "write" },
    { purpose: "Other" },
    { default: "allow" },
    { consent: false },
    { revision: 0 },
  ]) {
    assert.throws(() =>
      parseDemo(JSON.stringify({ ...JSON.parse(text), ...patch })),
    );
  }
  assert.throws(() =>
    parseDemo(text.replace("totalSales", "priceSensitivity")),
  );
  for (const raw of [
    "tools: []",
    "x: &x [*x]",
    "__proto__: {}",
    "access_token: nope",
    "a: Bearer marker",
  ]) {
    assert.throws(() => parseBlueprint(raw + "\ntools: [{name: test}]"));
  }
  const source = parseBlueprint(sampleText),
    config = defaults(source);
  for (const f of config.operations[0].fields)
    Object.assign(f, {
      classes: ["Public"],
      reason: "Necessary aggregate",
      allow: true,
    });
  assert.deepEqual(generate({ source, config, id: 1 }).files, {});
});
test("discovery metadata opt-in follows GCP and only selected tools", () => {
  const source = parseBlueprint(sampleText),
    config = defaults(source);
  Object.assign(config.operations[0].fields[0], {
    classes: ["Public"],
    reason: "Necessary aggregate",
    allow: true,
  });
  const build = () => generate({ source, config, id: 2 }).files;
  assert.equal(build()["toolspec.json"], undefined);
  config.registry = true;
  const files = build();
  assert.deepEqual(
    JSON.parse(files["toolspec.json"]).tools.map((x) => x.name),
    ["weekly_sales"],
  );
  assert.doesNotMatch(
    JSON.stringify(files),
    /inventory_summary|priceSensitivity|customerEmail|dashboardLink/,
  );
  assert.match(files["PROMPT.md"], /toolspec.json/);
  config.provider = "Portable";
  assert.equal(build()["toolspec.json"], undefined);
  assert.equal(build()["main.tf"], undefined);
});
test("OpenAPI sample detects protected fields and excludes them from the bundle", () => {
  const source = parseBlueprint(readFileSync("examples/sales.yaml", "utf8")),
    config = defaults(source);
  assert.deepEqual(
    source.ops[0].fields.map((f) => f.restricted),
    [false, true, true, true],
  );
  Object.assign(config.operations[0].fields[0], {
    allow: true,
    classes: ["Public"],
    reason: "Necessary aggregate",
  });
  const files = generate({ source, config, id: 1 }).files;
  assert.match(files["PROMPT.md"], /totalSales/);
  assert.doesNotMatch(
    JSON.stringify(files),
    /priceSensitivity|margin|customerEmail/,
  );
});
