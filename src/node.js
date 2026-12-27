// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from "node:fs";
const templates = Object.fromEntries(
  ["cloud.tf", "secret.tf"].map((name) => [
    name,
    readFileSync(new URL("studio/" + name, import.meta.url), "utf8"),
  ]),
);
export const read = (name) => templates[name];
