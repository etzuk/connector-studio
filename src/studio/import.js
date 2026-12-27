// SPDX-License-Identifier: Apache-2.0
import YAML from "yaml";
import { hash } from "./compiler.js";
import sample from "./retail.json" with { type: "json" };
export const sampleText = JSON.stringify(sample, null, 2);
function check(v) {
  if (!v)
    throw Error(
      "Use a sanitized OpenAPI 3 GET or read-only MCP tools/list document.",
    );
}
const ptr = (s) => String(s).replaceAll("~", "~0").replaceAll("/", "~1");
const isObject = (x) => x && typeof x === "object" && !Array.isArray(x);
function suggest(name) {
  const out = [];
  if (
    /employee|member|email|customer|phone|staff|address|name|password|token|secret/i.test(
      name,
    )
  )
    out.push("PII");
  if (/margin|profit|cost|commission|price[_-]?sensitivity/i.test(name))
    out.push("Business IP");
  if (
    /id$|trace|tenant|store|internal|private|debug|_meta|cookie|credential|authorization|api[_-]?key/i.test(
      name,
    )
  )
    out.push("Internal");
  return out.length ? out : ["Unknown"];
}
export function parseBlueprint(raw) {
  check(
    typeof raw === "string" && new TextEncoder().encode(raw).length <= 125000,
  );
  const doc = YAML.parse(raw, {
    maxAliasCount: 0,
    strict: true,
    uniqueKeys: true,
  });
  function clean(x, depth) {
    check(depth < 48);
    if (typeof x === "string")
      check(!/Bearer\s+\S+|-----BEGIN .*PRIVATE KEY|\w+:\/\/\S+@/i.test(x));
    if (typeof x === "string")
      check(
        !/\b(?:sk-[a-zA-Z0-9_-]{18,}|AIza[\w-]{30,}|eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+)\b/.test(
          x,
        ),
      );
    if (x && typeof x === "object")
      for (const [k, v] of Object.entries(x)) {
        check(!["__proto__", "constructor", "prototype"].includes(k));
        check(
          !/^(authorization|cookie|access_token|refresh_token|client_secret|private_key|password|api[-_]?key)$/i.test(
            k,
          ) || isObject(v),
        );
        clean(v, depth + 1);
      }
  }
  clean(doc, 0);
  const ops = [];
  let count = 0;
  function resolve(s, p) {
    const seen = new Set();
    while (s?.$ref) {
      p = s.$ref;
      if (
        typeof p !== "string" ||
        !p.startsWith("#/") ||
        seen.has(p) ||
        seen.size > 20 ||
        Object.keys(s).some(
          (k) => !["$ref", "summary", "description"].includes(k),
        )
      )
        return [null, "unresolved"];
      seen.add(p);
      s = p
        .slice(2)
        .split("/")
        .reduce((a, k) => {
          k = k.replaceAll("~1", "/").replaceAll("~0", "~");
          return a && Object.hasOwn(a, k) ? a[k] : null;
        }, doc);
    }
    return [s, p];
  }
  function operation(name, method, path, pointer) {
    check(
      typeof name === "string" &&
        name.length > 0 &&
        name.length <= 240 &&
        ops.length < 40,
    );
    check(!/[\r\n\x00-\x1f]/.test(name) && (!path || !/[?#\r\n]/.test(path)));
    check(
      /^[A-Za-z][\w.-]{0,90}$/.test(name) && !ops.some((o) => o.name === name),
    );
    if (path)
      check(/^\/[A-Za-z0-9_{}./-]{0,180}$/.test(path) && !path.includes(".."));
    const op = {
      name,
      method,
      path,
      pointer,

      schemas: [],
      fields: [],
    };
    ops.push(op);
    return (side, route, schema, p) => {
      check(/^[a-z0-9_./ +-]{1,100}$/i.test(route));
      const root = { side, route, pointer: p };
      op.schemas.push(root);
      if (!schema) {
        root.missing = true;
        return;
      }
      function walk(s, path, at, depth) {
        check(++count < 400);
        const [x, source] = resolve(s, at);
        const type = x?.type ?? (x?.properties ? "object" : "unknown");
        const unknown = () =>
          op.fields.push({
            side,
            route,
            path,
            type: "unknown",
            pointer: source,
            classes: ["Unknown"],
            ambiguous: true,
          });
        if (
          depth > 14 ||
          !isObject(x) ||
          x.oneOf ||
          x.anyOf ||
          x.allOf ||
          x.not ||
          x.if ||
          x.patternProperties ||
          x.nullable ||
          x.writeOnly ||
          x.contentEncoding ||
          ![
            "object",
            "array",
            "string",
            "number",
            "integer",
            "boolean",
          ].includes(type)
        )
          return unknown();
        if (type === "object") {
          if (!isObject(x.properties)) return unknown();
          for (const [k, v] of Object.entries(x.properties)) {
            if (!/^[\w-]+$/.test(k)) {
              unknown();
              continue;
            }
            walk(
              v,
              path + "." + k,
              source + "/properties/" + ptr(k),
              depth + 1,
            );
          }
          if (x.additionalProperties && x.additionalProperties !== false)
            unknown();
        } else if (type === "array")
          walk(x.items, path + "[]", source + "/items", depth + 1);
        else
          op.fields.push({
            side,
            route,
            path,
            type,
            pointer: source,
            classes: suggest(path),
          });
      }
      walk(
        schema,
        side === "input" && route !== "input" ? "$." + route : "$",
        p,
        0,
      );
      root.schema = op.fields
        .filter((f) => f.route === route && f.side === side)
        .map(({ type, path }) => ({ type, path }));
    };
  }
  let format, version;
  if (Array.isArray(doc?.tools ?? doc?.result?.tools)) {
    format = "MCP tools/list";
    version = "Unknown";
    const root = doc.tools ? doc : doc.result;
    check(!root.nextCursor);
    root.tools.forEach((t, i) => {
      if (
        t.annotations?.readOnlyHint === false ||
        t.annotations?.destructiveHint === true ||
        t.operation === "write"
      )
        return;
      const p = (doc.tools ? "#" : "#/result") + "/tools/" + i;
      const add = operation(t.name, "MCP", null, p);
      for (const side of ["input", "output"])
        add(side, side, t[side + "Schema"], p + "/" + side + "Schema");
    });
  } else {
    check(/^3\.\d+\.\d+$/.test(doc?.openapi) && isObject(doc.paths));
    format = "OpenAPI " + doc.openapi;
    version = String(doc.info?.version ?? "Unknown");
    for (const [path, rawItem] of Object.entries(doc.paths)) {
      const [item, p] = resolve(rawItem, "#/paths/" + ptr(path));
      check(item && path.startsWith("/"));
      for (const [key, op] of Object.entries(item)) {
        if (key !== "get") continue;
        const base = p + "/" + key;
        const add = operation(
          op.operationId || "get_" + ops.length,
          key.toUpperCase(),
          path,
          base,
        );
        for (const [parent, parameters] of [
          [p, item.parameters],
          [base, op.parameters],
        ]) {
          (parameters || []).forEach((v, i) => {
            const [param, at] = resolve(v, parent + "/parameters/" + i);
            add(
              "input",
              (param?.in || "unknown") + "." + (param?.name || i),
              param?.schema,
              at + (param?.schema ? "/schema" : ""),
            );
          });
        }
        function content(side, label, part, p) {
          const [v, at] = resolve(part, p);
          if (!v?.content || !Object.keys(v.content).length)
            return add(side, label, v?.schema, at + "/schema");
          for (const [mime, media] of Object.entries(v.content))
            add(
              side,
              label + " " + mime,
              media.schema,
              at + "/content/" + ptr(mime) + "/schema",
            );
        }
        if (op.requestBody)
          content("input", "body", op.requestBody, base + "/requestBody");
        for (const [status, v] of Object.entries(op.responses || {}))
          content("output", status, v, base + "/responses/" + ptr(status));
      }
    }
  }
  check(ops.length && ops.reduce((a, o) => a + o.fields.length, 0) <= 240);
  for (const o of ops) {
    for (const f of o.fields) {
      f.restricted = !!f.ambiguous || f.classes.some((c) => c !== "Unknown");
      if (
        /^2/.test(f.route) === false &&
        f.side === "output" &&
        f.route !== "output"
      )
        f.restricted = true;
    }
  }
  return {
    origin: raw === sampleText ? "Synthetic retail" : "Imported blueprint",
    format,
    version: String(version).slice(0, 40),
    sha256: hash(raw),
    ops,
  };
}
