// SPDX-License-Identifier: Apache-2.0
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { Plan } from "./ConnectorPlan";
import { generate, defaults, labels, settings } from "./studio/compiler";
import { parseBlueprint, sampleText } from "./studio/import";
import "./pilot.css";

const key = "connector.local.rc1";
const api = {
  async studioPlan(workspaceId, payload) {
    const workspace = JSON.parse(localStorage.getItem(key));
    if (!workspace || workspace.id !== workspaceId)
      throw Error("Workspace changed. Reload this page.");
    if (payload?.action === "import") {
      try {
        workspace.source = parseBlueprint(
          payload.kind === "sample" ? sampleText : payload.raw,
        );
      } catch {
        throw Error(
          "Check your sanitized OpenAPI 3 GET or MCP tools/list schema. Use simple identifiers, local references and no credentials.",
        );
      }
    }
    const source = workspace.source;
    const draft = workspace.plans[source.sha256] ?? {
      id: 0,
      config: defaults(source),
    };
    if (payload && payload.action !== "import") {
      if (payload.revision !== draft.id || payload.digest !== source.sha256)
        throw Error("Newer revision found. Reload before continuing.");
      if (!payload.action) {
        const result = settings.safeParse(payload.config);
        if (!result.success)
          throw Error("Check scope, quota and field classifications.");
        draft.previous = draft.config;
        draft.config = result.data;
        draft.id++;
        workspace.plans[source.sha256] = draft;
      }
    }
    const compiled = generate({ ...draft, source });
    if (payload?.action !== "confirm") compiled.files = {};
    if (payload && payload.action !== "confirm")
      localStorage.setItem(key, JSON.stringify(workspace));
    return { ...draft, source, labels, ...compiled };
  },
};
function Pilot() {
  const [workspace, set] = useState(() =>
    JSON.parse(localStorage.getItem(key)),
  );
  const [error, warn] = useState("");
  function start(event) {
    event.preventDefault();
    const name = event.target.elements.company.value.trim();
    if (!name) return;
    const data = {
      name,
      id: crypto.randomUUID(),
      plans: {},
      source: parseBlueprint(sampleText),
    };
    try {
      localStorage.setItem(key, JSON.stringify(data));
      set(data);
    } catch {
      warn("Allow local storage to save your pilot.");
    }
  }
  return (
    <main className="connector-studio">
      <header>
        <b>◈ &nbsp; Connector Studio</b>
        <span>Private pilot</span>
      </header>
      {workspace ? (
        <>
          <div className="cs-system">
            <div>
              <small>{workspace.name}</small>
              <h1>Connectors &amp; MCP</h1>
            </div>
            <span>Local drafts · No live access</span>
          </div>
          <Plan api={api} workspaceId={workspace.id} />
        </>
      ) : (
        <form onSubmit={start}>
          <small>CONNECTORS &amp; MCP</small>
          <h1>Design your first AI connector</h1>
          <p>
            Try a retail example or bring your own API schema. Choose what an
            assistant can see, review the configuration and copy a brief for
            your AI coder.
          </p>
          <label>
            Workspace name
            <input
              name="company"
              placeholder="Demo Retail"
              required
              maxLength={48}
            />
          </label>
          <button className="cs-primary">Create workspace →</button>
          <p>
            {error ||
              "Stored only in this browser profile. Use a private device and synthetic data. No sign-in or cloud account required."}
          </p>
        </form>
      )}
      <footer>
        Planning only · No deployment, compliance certification or live business
        connection
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<Pilot />);
