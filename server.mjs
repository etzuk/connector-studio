// SPDX-License-Identifier: Apache-2.0
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { readFileSync, statSync } from "node:fs";
import { bindDemo } from "./src/demo-policy.js";
const [, , file, pin] = process.argv;
const gate = bindDemo(() => {
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 16384) throw Error("Denied");
  return readFileSync(file, "utf8");
}, pin);
const server = new Server(
  { name: "synthetic-retail", version: "0.1.0-rc.2" },
  { capabilities: { tools: {} } },
);
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: gate.list(),
}));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) =>
  gate.call(params.name, params.arguments),
);
await server.connect(new StdioServerTransport());
