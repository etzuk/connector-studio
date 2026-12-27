// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from "react";
import { parseDemo } from "./demo-policy.js";
import { Sparkles } from "lucide-react";
import { zipSync, strToU8 } from "fflate";
import { syntheticPreview } from "./studio/preview.js";
import "./connector-studio.css";

function supportsDemo(text) {
  try {
    parseDemo(text);
    return true;
  } catch {
    return false;
  }
}
const steps = [
  "Tools",
  "Field access",
  "Configuration",
  "Review",
  "AI handoff",
];
function download(name, bytes, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function Choice({ label, value, values, onChange }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
export function Plan({ workspaceId, api }) {
  const [raw, setRaw] = useState("");

  const [plan, setPlan] = useState(null),
    [config, setConfig] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [step, setStep] = useState(0),
    [index, setIndex] = useState(0),
    [notice, setNotice] = useState("");
  useEffect(() => {
    let current = true;
    api
      .studioPlan(workspaceId)
      .then((data) => {
        if (current) {
          setPlan(data);
          setConfig(data.config);
        }
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [workspaceId, api]);
  useEffect(() => {
    document
      .querySelector(".connector-studio .cs-bar")
      ?.scrollIntoView({ block: "nearest" });
  }, [step]);
  if (!plan)
    return <p role="status">{error || "Loading your connector plan…"}</p>;
  const { source, labels, review, files, id } = plan;
  const dirty = config !== plan.config;
  const count = config.operations.filter((o) => o.selected).length;
  const selected = source.ops[index];
  function edit(change) {
    const next = structuredClone(config);
    change(next);
    setConfig(next);
    setNotice("");
  }
  function update(key, value) {
    edit((next) => {
      next[key] = value;
    });
  }
  async function action(payload) {
    setBusy(true);
    setError("");
    try {
      const data = await api.studioPlan(workspaceId, payload);
      setPlan(data);
      setConfig(data.config);
      setIndex(0);
      setRaw("");
      const generated = !!data.files["PROMPT.md"];
      setStep(generated ? 4 : 0);
      setNotice(
        generated
          ? "Scope confirmed for this draft only."
          : "Loaded " + data.source.origin,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const sample = source.origin === "Synthetic retail";
  const load = (kind) =>
    action({ action: "import", kind, ...(kind === "upload" ? { raw } : {}) });
  function preset() {
    edit((next) => {
      next.operations.forEach((op, i) => {
        op.selected = i === 0;
        op.fields.forEach((f, j) => {
          const leaf = source.ops[i].fields[j];
          f.allow =
            i === 0 &&
            leaf.side === "output" &&
            ["$.totalSales", "$.dashboardLink"].includes(leaf.path);
          if (f.allow) {
            f.classes = ["Public"];
            f.reason =
              leaf.path === "$.dashboardLink"
                ? "Generic link"
                : "Necessary aggregate";
          }
        });
      });
    });
    setIndex(0);
    setStep(1);
  }
  async function save(nextStep) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await api.studioPlan(
        workspaceId,
        dirty || !id
          ? { revision: id, digest: source.sha256, config }
          : undefined,
      );
      if (
        source.sha256 !== data.source.sha256 ||
        (!dirty && id && data.id !== id)
      )
        throw Error("This plan changed. Reload to review the latest version.");
      setPlan(data);
      setConfig(data.config);
      setStep(nextStep);
      setNotice("Saved revision " + data.id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function go(n) {
    if (n === 4 && files["PROMPT.md"] && !dirty) return setStep(4);
    if (n >= 3) return save(3);
    if (n === 1 && !config.operations[index].selected && count)
      setIndex(config.operations.findIndex((o) => o.selected));
    setStep(n);
  }
  const choices = (key, label, values) => (
    <Choice
      label={label}
      value={config[key]}
      values={values}
      onChange={(v) => update(key, v)}
    />
  );
  return (
    <>
      <div className="cs-bar">
        <strong>
          {id ? "Revision " + id : "New plan"}
          {dirty ? " · Unsaved" : ""}
        </strong>
        <button
          disabled={busy || !count || (!dirty && !!id)}
          onClick={() => save(step)}
        >
          Save revision
        </button>
        <button
          className="cs-primary"
          disabled={busy || !count}
          onClick={() => go(3)}
        >
          <Sparkles size={16} /> Review for AI handoff
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div role="status">{notice}</div>
      <fieldset disabled={busy}>
        <div className="cs-steps">
          {steps.map((title, n) => (
            <button
              key={n}
              aria-current={step === n ? "step" : undefined}
              disabled={!count && n >= 3}
              onClick={() => go(n)}
            >
              {n + 1}. {title}
            </button>
          ))}
        </div>
        <article>
          {step === 0 && (
            <>
              <section className="cs-import">
                <small>
                  {source.origin} · {source.format} · {source.version}
                </small>
                <h2>
                  {sample
                    ? "Try a weekly sales connector"
                    : "Choose the tools your assistant needs"}
                </h2>
                <p>
                  {sample
                    ? "Start with the sales total and a generic dashboard link. Review each field before you share."
                    : "Verify read-only behavior and inferred schemas before use."}
                </p>
                <div className="cs-row">
                  {sample ? (
                    <button className="cs-primary" onClick={preset}>
                      Use safe preset
                    </button>
                  ) : (
                    <button onClick={() => load("sample")}>
                      Try retail sample
                    </button>
                  )}
                </div>
                <details>
                  <summary>Import your API or MCP blueprint</summary>
                  <p>
                    OpenAPI 3 GET or MCP tools/list · JSON or YAML · 125 KB.
                    Only use approved schema metadata. Remove examples,
                    credentials and real records. Save edits before switching.
                  </p>
                  <input
                    type="file"
                    aria-label="Schema file"
                    accept=".json,.yaml,.yml"
                    onChange={async (e) => {
                      const f = e.target.files[0];
                      if (f && f.size <= 125000) setRaw(await f.text());
                      else setError("Choose a file up to 125 KB.");
                    }}
                  />
                  <textarea
                    aria-label="Schema text"
                    placeholder="Paste sanitized blueprint"
                    value={raw}
                    onChange={(e) => setRaw(e.target.value)}
                  />
                  <button disabled={!raw.trim()} onClick={() => load("upload")}>
                    Import blueprint
                  </button>
                </details>
              </section>
              <h2>
                Tools for read-only review · {count} of {source.ops.length}{" "}
                selected
              </h2>
              <p>
                Unspecified fields are denied. Selecting a tool does not grant
                access.
              </p>
              {source.ops.map((op, i) => (
                <div className="cs-tool" key={op.name}>
                  <label>
                    <input
                      type="checkbox"
                      checked={config.operations[i].selected}
                      onChange={(e) =>
                        edit((next) => {
                          next.operations[i].selected = e.target.checked;
                        })
                      }
                    />
                    <span>
                      <b>{op.name}</b>
                      <code>
                        {op.method} {op.path || op.name}
                      </code>
                    </span>
                  </label>
                  <button
                    onClick={() => {
                      setIndex(i);
                      setStep(1);
                    }}
                  >
                    Inspect fields
                  </button>
                </div>
              ))}
              <details>
                <summary>Blueprint fingerprint</summary>
                <code>{source.sha256}</code>
              </details>
            </>
          )}
          {step === 1 && (
            <>
              <label>
                Operation
                <select
                  value={index}
                  onChange={(e) => setIndex(+e.target.value)}
                >
                  {source.ops.map((op, i) => (
                    <option value={i} key={op.name}>
                      {op.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={config.operations[index].selected}
                  onChange={(e) =>
                    edit((next) => {
                      next.operations[index].selected = e.target.checked;
                    })
                  }
                />{" "}
                Include this tool
              </label>
              <details>
                <summary>Input and output schemas</summary>
                <pre>{JSON.stringify(selected.schemas, null, 2)}</pre>
              </details>
              <p>
                Only a Public field with a necessary aggregate or a justified
                filter or generic link is eligible. Sensitive and ambiguous
                fields stay blocked.
              </p>
              {selected.fields.map((field, j) => {
                const f = config.operations[index].fields[j];
                const modify = (fn) =>
                  edit((next) => fn(next.operations[index].fields[j]));
                const locked = field.restricted || field.ambiguous;
                return (
                  <div key={j} className="cs-field">
                    <code>
                      {field.side} · {field.route} · {field.path} · {field.type}
                    </code>
                    <div className="cs-row">
                      {labels.map((l) => (
                        <label key={l}>
                          <input
                            type="checkbox"
                            checked={f.classes.includes(l)}
                            disabled={locked}
                            onChange={(e) =>
                              modify((v) => {
                                v.classes = e.target.checked
                                  ? [
                                      ...v.classes.filter(
                                        (x) => x !== "Unknown",
                                      ),
                                      l,
                                    ]
                                  : v.classes.filter((x) => x !== l);
                                if (!v.classes.length) v.classes = ["Unknown"];
                                v.allow = false;
                              })
                            }
                          />
                          {l}
                        </label>
                      ))}
                    </div>
                    <div className="cs-row">
                      <Choice
                        label="Rationale"
                        value={f.reason}
                        values={[
                          "Unreviewed",
                          "Necessary aggregate",
                          "Required filter",
                          "Generic link",
                          "Restricted detail",
                          "Unresolved",
                        ]}
                        onChange={(reason) =>
                          modify((v) => {
                            v.reason = reason;
                            if (!v.classes.length) v.classes = ["Unknown"];
                            v.allow = false;
                          })
                        }
                      />
                      <label>
                        <input
                          type="checkbox"
                          checked={f.allow}
                          disabled={
                            locked ||
                            f.classes.join() !== "Public" ||
                            ![
                              "Necessary aggregate",
                              "Required filter",
                              "Generic link",
                            ].includes(f.reason)
                          }
                          onChange={(e) =>
                            modify((v) => {
                              v.allow = e.target.checked;
                            })
                          }
                        />
                        {locked ? "Blocked" : "Request access"}
                      </label>
                    </div>
                  </div>
                );
              })}
            </>
          )}
          {step === 2 && (
            <>
              <h2>Connection policy</h2>
              <p>
                Internal is first-party. ChatGPT and Partner are third-party.
                All require business consent. Memory is prohibited.
              </p>
              <div className="cs-grid">
                {choices("identity", "Identity", [
                  "Business user · OAuth PKCE",
                  "Workforce SSO · OAuth PKCE",
                ])}
                <label>
                  OAuth scope
                  <input
                    value={config.scope}

                    onChange={(e) => update("scope", e.target.value)}
                  />
                </label>
                {choices("rules", "Human review profile", [
                  "Baseline",
                  "Regulated data",
                  "Contract review",
                ])}
                {choices("audience", "Audience", [
                  "Internal",
                  "ChatGPT",
                  "Partner",
                ])}
                {choices("purpose", "Purpose", [
                  "Reporting",
                  "Inventory monitoring",
                  "Staff operations",
                  "Catalog lookup",
                ])}
                {choices("retention", "Retention", [
                  "No storage",
                  "Session only",
                ])}
                <label>
                  Calls per minute
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    value={config.quota || ""}
                    onChange={(e) => update("quota", Number(e.target.value))}
                  />
                </label>
                {choices("provider", "Deployment target", ["GCP", "Portable"])}
                {choices("agent", "AI coder", [
                  "Codex",
                  "Claude Code",
                  "Antigravity",
                  "Other",
                ])}
              </div>
              {config.provider === "GCP" && (
                <label>
                  <input
                    type="checkbox"
                    checked={config.registry}
                    onChange={(e) => update("registry", e.target.checked)}
                  />
                  Include Agent Registry discovery draft
                </label>
              )}
              {config.provider === "GCP" && (
                <label>
                  <input
                    type="checkbox"
                    checked={config.secret}
                    onChange={(e) => update("secret", e.target.checked)}
                  />{" "}
                  Include a Secret Manager reference
                </label>
              )}
              <h2>Coder permissions</h2>
              {Object.entries({
                patch: "Propose patches",
                tests: "Run isolated tests",
                iac: "Validate infrastructure files",
                pr: "Request private PR after separate authorization",
              }).map(([k, label]) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={config[k]}
                    onChange={(e) => update(k, e.target.checked)}
                  />
                  {label}
                </label>
              ))}
              <p>No secrets, customer records, merging or deployment.</p>
            </>
          )}
          {step === 3 && (
            <>
              <h2>Review revision {id}</h2>
              <p>Required human reviews · {review.missing.join(", ")}</p>
              {review.stops.map((v) => (
                <p key={v}>{v}</p>
              ))}
              <p>{review.security}</p>
              <p>{review.privacy}</p>
              <p>{review.legal}</p>
              <p>
                {config.audience === "Internal" ? "First-party" : "Third-party"}{" "}
                · {config.audience} · {config.scope} · {config.quota}{" "}
                calls/minute · {config.retention} · {config.purpose} ·{" "}
                {config.provider}{" "}
                {config.registry && config.provider === "GCP"
                  ? "with Agent Registry"
                  : ""}
              </p>
              {sample && config.operations[0].selected && (
                <details open>
                  <summary>
                    Synthetic comparison · internal dashboard vs external
                    assistant
                  </summary>
                  <pre>{JSON.stringify(syntheticPreview(plan), null, 2)}</pre>
                </details>
              )}
              {plan.terraformPreview && (
                <details>
                  <summary>GCP configuration · main.tf</summary>
                  <pre>{plan.terraformPreview}</pre>
                </details>
              )}
              <p>
                Confirm the listed tools and fields for your chosen coder. This
                releases a draft only. Legal and deployment approvals are still
                pending.
              </p>
              <pre>
                {JSON.stringify(
                  source.ops
                    .filter((_, i) => config.operations[i].selected)
                    .map(({ name, path }) => ({ name, path })),
                  null,
                  2,
                )}
              </pre>
              <details open>
                <summary>Proposed projection</summary>
                <pre>{JSON.stringify(plan.preview, null, 2)}</pre>
              </details>
              <details>
                <summary>Changes</summary>
                <pre>{JSON.stringify(review.changes, null, 2)}</pre>
              </details>
            </>
          )}
          {step === 4 && (
            <>
              <h2>
                {config.agent} · Revision {id}
              </h2>
              <p>
                Review before sharing with your authorized coding agent. No
                connection has been activated. {review.stops.length} blockers
                require review.
              </p>
              <div className="cs-row">
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(files["PROMPT.md"]);
                      setNotice("Prompt copied");
                    } catch {
                      setNotice(
                        "Select the prompt below and copy it manually.",
                      );
                    }
                  }}
                >
                  Copy prompt
                </button>
                <button
                  onClick={() =>
                    download(
                      "connector-" + id + ".zip",
                      zipSync(
                        Object.fromEntries(
                          Object.entries(files).map(([name, v]) => [
                            name,
                            strToU8(v),
                          ]),
                        ),
                      ),
                      "application/zip",
                    )
                  }
                >
                  Download bundle
                </button>
              </div>
              {sample && supportsDemo(files["policy.json"]) && (
                <section>
                  <h2>Run a synthetic MCP test</h2>
                  <p>
                    Save the policy in the project folder and run{" "}
                    <code>npm run demo -- policy.json</code> No cloud access or
                    real account needed.
                  </p>
                  <button
                    onClick={() =>
                      download(
                        "policy.json",
                        files["policy.json"],
                        "application/json",
                      )
                    }
                  >
                    Save demo policy
                  </button>
                </section>
              )}
              <textarea
                aria-label="AI coder prompt"
                readOnly
                value={files["PROMPT.md"]}
              />
              {Object.entries(files)
                .filter(([k]) => k !== "PROMPT.md")
                .map(([k, v]) => (
                  <details key={k}>
                    <summary>{k}</summary>
                    <pre>{v}</pre>
                  </details>
                ))}
            </>
          )}
        </article>
        {step === 3 && (
          <button
            className="cs-primary"
            disabled={!review.ready || dirty}
            onClick={() =>
              action({ action: "confirm", revision: id, digest: source.sha256 })
            }
          >
            Confirm scope &amp; generate
          </button>
        )}
        {step < 3 && (
          <button
            disabled={!count}
            className="cs-primary"
            onClick={() => go(step + 1)}
          >
            {step >= 2 ? "Save and continue" : "Continue"} →
          </button>
        )}
      </fieldset>
    </>
  );
}
