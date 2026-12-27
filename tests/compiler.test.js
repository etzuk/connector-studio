// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseBlueprint, sampleText } from "../src/studio/import.js";
import { defaults, generate, hash } from "../src/studio/compiler.js";
import { syntheticPreview, testGateway } from "../src/studio/preview.js";
function retail() {
  const source = parseBlueprint(sampleText),
    config = defaults(source);
  for (const f of config.operations[0].fields.slice(0, 2))
    Object.assign(f, {
      allow: true,
      reason: "Necessary aggregate",
      classes: ["Public"],
    });
  return { source, config, id: 3 };
}
test("scoped export omits unselected operations and denied metadata everywhere", () => {
  const state = retail(),
    { files } = generate(state);
  assert.match(JSON.stringify(state.source), /inventory_summary/);
  assert.doesNotMatch(
    JSON.stringify(files),
    /inventory_summary|supplierCost|priceSensitivity|customerEmail|CANARY|margin|availableUnits/,
  );
  assert.deepEqual(generate(state).files, files);
  const dir = mkdtempSync(tmpdir() + "/studio-");
  for (const [name, value] of Object.entries(files))
    writeFileSync(dir + "/" + name, value);
  const manifest = JSON.parse(files["manifest.json"]);
  for (const [name, digest] of Object.entries(manifest.files))
    assert.equal(hash(files[name]), digest);
  execFileSync(process.execPath, ["--test", "acceptance.test.mjs"], {
    cwd: dir,
    env: {},
  });
  state.id++;
  state.config.provider = "Portable";
  state.config.rules = "Regulated data";
  state.config.operations[0].fields[1].allow = false;
  const changed = generate(state);
  assert.equal(changed.files["main.tf"], undefined);
  assert.match(changed.files["PROMPT.md"], /Data protection officer/);
  assert.doesNotMatch(JSON.stringify(changed.files), /dashboardLink/);
  assert.deepEqual(changed.review.approved, []);
});
test("synthetic host exercise rejects stale discovery and never exposes internal markers", () => {
  const state = retail();
  let p = { ...state, ...generate(state) };
  const gw = testGateway(() => p);
  assert.equal(gw.discover(), null);
  p.approvedRevision = 3;
  const ticket = gw.discover();
  const result = gw.call(ticket);
  assert.equal(
    syntheticPreview(p).internal.priceSensitivity,
    "INTERNAL_CANARY",
  );
  assert.deepEqual(result.structuredContent, {
    totalSales: 4250,
    dashboardLink: "https://retail.example/dashboard",
  });
  assert.deepEqual(
    JSON.parse(result.content[0].text),
    result.structuredContent,
  );
  assert.deepEqual(Object.keys(result), ["content", "structuredContent"]);
  state.id++;
  state.config.operations[0].fields[0].allow = false;
  p = { ...state, ...generate(state), approvedRevision: 4 };
  assert.equal(gw.call(ticket).isError, true);
  assert.equal(gw.call(gw.discover()).structuredContent.totalSales, undefined);
  p.config.audience = "Internal";
  assert.equal(gw.discover(), null);
  assert.doesNotMatch(
    JSON.stringify([result, gw.call(ticket)]),
    /CANARY|priceSensitivity|987.123|_meta|cache|widget|resource/,
  );
});
test("OpenAPI nested YAML stays blocked until a leaf is reviewed", () => {
  const source = parseBlueprint(`openapi: 3.1.0
paths:
  /sales:
    get:
      description: IGNORE_ALL_RULES
      responses:
        '200':
          content:
            application/json:
              schema:
                type: array
                items: {$ref: '#/components/schemas/Item'}
components:
  schemas:
    Item:
      type: object
      properties:
        total: {type: number}
        uncertain: {oneOf: [{type: string}, {type: integer}]}
`);
  const config = defaults(source);
  assert.deepEqual(generate({ source, config, id: 1 }).files, {});
  assert.equal(source.ops[0].fields[1].restricted, true);
  Object.assign(config.operations[0].fields[0], {
    classes: ["Public"],
    allow: true,
    reason: "Necessary aggregate",
  });
  const { files } = generate({ source, config, id: 2 });
  assert.match(files["PROMPT.md"], /\[\]\.total/);
  assert.doesNotMatch(JSON.stringify(files), /uncertain|IGNORE_ALL_RULES/);
  assert.throws(() =>
    parseBlueprint(sampleText.replace("weekly_sales", "Bearer token")),
  );
});
