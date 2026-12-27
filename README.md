# Connector Studio · 0.1.0-rc.2

[Public pre-release](https://github.com/etzuk/connector-studio/releases/tag/v0.1.0-rc.2) for a customer-run connector planner. Use the included fictional shop to design a read-only tool, review its disclosure policy and test it with a real MCP client over stdio. This candidate is licensed under [Apache-2.0](LICENSE). Live GCP, real OAuth and production connections to external assistants remain untested.

[Download the evaluation ZIP](https://github.com/etzuk/connector-studio/releases/download/v0.1.0-rc.2/connector-studio-0.1.0-rc.2-evaluation.zip) to try the prebuilt dashboard. The tagged archives retain their original pre-publication documentation.

## First run

Use Node.js 24 with npm and a current desktop browser. From the extracted folder run

```sh
npm ci --ignore-scripts
npm start
```

Open **http://127.0.0.1:8174/** on the same computer. Stop with Ctrl+C. The evaluation ZIP also contains a prebuilt UI. Run `node serve.mjs` to try that UI without installing packages. The CLI and source build require the install above. No cloud project, sign-in or API keys are needed.

1. Enter a fictional workspace name and select **Create workspace**. Select **Use safe preset**. Inspect the sales total and generic link. Customer email, business IP and nested details stay blocked.
2. Open **3. Configuration**. Keep the defaults for the executable demo. Optionally select **Include Agent Registry discovery draft**. Use **Review for AI handoff** to save a revision. Reopen the same URL in the same browser profile to resume.
3. Compare the synthetic internal view and the external response. Inspect the GCP template and required reviewers. **Confirm scope & generate** releases the draft for this revision only. It records no independent approvals.
4. Copy the prompt or download the full bundle. The receiving coder needs all the files to verify the manifest. Inspect all names and paths before transferring. Never run unreviewed generated code.
5. Select **Save demo policy**. Save policy.json beside package.json. In a second terminal in that directory run

```sh
npm run demo -- policy.json
```

The SDK client starts a child MCP process, discovers weekly_sales, checks the allowed projection and attempts a forbidden tenant override. The preset returns 4250 and a generic example link. Deselect the link, save a new revision and repeat to see just the total. For a CLI-only check use `npm run demo` with no file. It generates the preset in a temporary directory.

### Bring a schema

Under **1. Tools** expand **Import your API or MCP blueprint**. Try examples/sales.yaml or src/studio/retail.json. Choose **Inspect fields**, classify totalSales as Public, choose Necessary aggregate and request access. Only explicit eligible scalar leaves can be requested. Review each rationale. Unselected operations, blocked fields, internal diffs and source descriptions stay out of the handoff. An incomplete success schema or no allowed output blocks generation.

Use sanitized OpenAPI 3 GET or an MCP tools/list snapshot in JSON or YAML, up to 125 KB, 40 tools and 240 leaves. Simple identifiers and local references only. Complex unions and unresolved types stay denied. The parser extracts metadata, skips explicit writes and cannot establish real handler behavior. Review required inputs, read semantics, schema drift and upstream authorization independently. There is no remote fetch or execution of imported APIs.

### How to use the outputs

Internal represents a first-party audience. ChatGPT and Partner represent external audiences. Each draft targets one audience. All share conservative disclosure rules. OAuth, verified resource audience, business consent, retention, review profiles and quota are design inputs. The compiler generates a scoped contract, policy, projection, adapter metadata, proposed notices, test cases, an offline consistency test, permissions and a prompt for your own AI coding agent. After inspecting the bundle, run `node --test acceptance.test.mjs` inside its extracted directory. Digests are integrity checks. A trusted reviewer must independently verify the source revision and intended recipient.

GCP mode emits main.tf with a private Cloud Run service, service-scoped invoker and optional reference to a versioned secret. Project, region, image and service identities are intentionally unset. Validate alongside policy.json using Terraform init with backend disabled and terraform validate. Never apply this example. The stdio demo is not a Cloud Run image. Portable mode omits provider artifacts.

The optional Agent Registry export provides minimal tool descriptions and read-only hints for manual review, plus a documented command with placeholders. Compare with the real serving schema, verify audience, IAM, endpoint and access first. No automatic registration, IAM changes or discovery sync. See [Google documentation](https://docs.cloud.google.com/agent-registry/register-mcp-servers).

## Verification

Run `npm test` and `npm run demo`. For the UI test start the app, then run `npx playwright install chromium` followed by `npm run ui` in another terminal. Alternatively set CHROMIUM_PATH to an installed Chromium executable. The test uses a fresh browser context, the loopback entry point and the downloaded policy.

See SECURITY.md for trust boundaries, RELEASE.md for scope and THIRD_PARTY_NOTICES.txt for dependency licenses.

## License and attribution

The original work in this version is licensed under the Apache License, Version 2.0. Copyright remains with the respective rights holders. See [LICENSE](LICENSE), [NOTICE](NOTICE) and [RIGHTS.md](RIGHTS.md). Third-party components retain their own licenses. Preserve the accompanying notices when redistributing. The package is marked private to avoid accidental npm publication. No warranty is provided.

## Rebuild the release archives

From a clean Linux checkout of the candidate tag, use the same Node 24.22.3 and npm 11.19.1 versions with Python 3. Run `npm ci --ignore-scripts`, `npm run build`, then `python3 scripts/package.py ../out`. This uses the tracked inventory snapshot and the three freshly built assets. Compare their ZIP hashes with the separately supplied SHA256SUMS file. The ZIP entries use fixed metadata and no compression. Inventory timestamps and serial numbers are fixed at release preparation in the committed SBOM.
