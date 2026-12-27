// SPDX-License-Identifier: Apache-2.0
import { z } from "zod";
import { hash } from "./studio/compiler.js";
import { syntheticPreview } from "./studio/preview.js";

// Strict, deliberately small executable subset of the proposal format.
const leaf = z
  .strictObject({
    side: z.literal("output"),
    route: z.literal("output"),
    path: z.enum(["$.totalSales", "$.dashboardLink"]),
    type: z.enum(["number", "string"]),
    reason: z.enum(["Necessary aggregate", "Generic link"]),
    decision: z.literal("allow"),
  })
  .refine((f) => f.type === (f.path === "$.totalSales" ? "number" : "string"));
const policy = z.strictObject({
  revision: z.number().int().positive(),
  source: z.string().regex(/^[0-9a-f]{64}$/),
  mode: z.literal("proposal-only"),
  audience: z.literal("ChatGPT"),
  purpose: z.literal("Reporting"),
  identity: z.literal("Business user · OAuth PKCE"),
  scope: z.literal("reports.read"),
  resource: z.literal("REQUIRED_VERIFIED_AUDIENCE"),
  consent: z.literal("Explicit per business"),
  retention: z.literal("No storage"),
  memory: z.literal(false),
  receipt: z.literal("Unknown"),
  quotaPerBusinessClientMinute: z.number().int().min(1).max(10000),
  default: z.literal("deny"),
  operations: z.tuple([
    z.strictObject({
      id: z.literal("op0"),
      fields: z.array(leaf).min(1).max(2),
    }),
  ]),
  registry: z.boolean(),
  reviewProfile: z.literal("Baseline"),
});
export function parseDemo(text) {
  const p = policy.parse(JSON.parse(text));
  const leaves = p.operations[0].fields.map(({ side, route, path, type }) => ({
    side,
    route,
    path,
    type,
  }));
  if (new Set(leaves.map((x) => x.path)).size !== leaves.length)
    throw Error("Duplicate field");
  const blueprint = {
    format: "MCP tools/list",
    operations: [
      { id: "op0", name: "weekly_sales", path: null, method: "MCP", leaves },
    ],
  };
  if (hash(JSON.stringify(blueprint, null, 2) + "\n") !== p.source)
    throw Error("Unsupported contract");
  return { p, leaves };
}
export function bindDemo(read, pin, clock = Date.now) {
  let calls = [];
  function current() {
    try {
      if (!pin) return null;
      const text = read();
      if (hash(text) !== pin) return null;
      return parseDemo(text);
    } catch {
      return null;
    }
  }
  return {
    list() {
      const active = current();
      if (!active) return [];
      return [
        {
          name: "weekly_sales",
          description: "Synthetic weekly report",
          inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
          },
          annotations: { readOnlyHint: true, destructiveHint: false },
        },
      ];
    },
    call(name, args) {
      const active = current();
      const denied = {
        isError: true,
        content: [{ type: "text", text: "Denied" }],
      };
      if (!active || name !== "weekly_sales" || Object.keys(args ?? {}).length)
        return denied;
      const now = clock();
      calls = calls.filter((t) => now - t < 60000);
      if (calls.length >= active.p.quotaPerBusinessClientMinute) return denied;
      calls.push(now);
      return syntheticPreview({
        preview: [{ id: "op0", leaves: active.leaves }],
      }).external;
    },
  };
}
