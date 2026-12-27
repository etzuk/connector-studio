// SPDX-License-Identifier: Apache-2.0
import { chromium, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { unzipSync, strFromU8 } from "fflate";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  async function open() {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => console.error(e));
    await page.goto("http://127.0.0.1:8174/");
    await expect(page.getByLabel("Workspace name")).toBeVisible();
    return page;
  }
  const page = await open();
  const click = (t) => page.getByText(t, { exact: true }).click();
  await page.getByLabel("Workspace name").fill("Test Retail");
  await click("Create workspace →");
  await click("Use safe preset");
  await click("3. Configuration");
  await page.getByLabel("Include Agent Registry discovery draft").check();
  await page.getByLabel("Calls per minute").fill("31");
  await click("Review for AI handoff");
  await click("GCP configuration · main.tf");
  await expect(
    page.getByText(/resource "google_cloud_run_v2_service"/),
  ).toBeVisible();
  await click("Confirm scope & generate");
  await click("Copy prompt");
  await expect(page.getByText("Prompt copied")).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toBe(await page.getByLabel("AI coder prompt").inputValue());
  expect(text).toContain("totalSales");
  expect(text).not.toMatch(
    /priceSensitivity|inventory_summary|CANARY|Test Retail/,
  );
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBeTruthy();
  const file = page.waitForEvent("download");
  await click("Download bundle");
  const zip = unzipSync(readFileSync(await (await file).path()));
  expect(strFromU8(zip["PROMPT.md"])).toBe(text);
  expect(Object.keys(zip)).toContain("toolspec.json");
  const demo = page.waitForEvent("download");
  await click("Save demo policy");
  const path = mkdtempSync(tmpdir() + "/probe-") + "/policy.json";
  await (await demo).saveAs(path);
  expect(readFileSync(path, "utf8")).toBe(strFromU8(zip["policy.json"]));
  execFileSync(process.execPath, ["demo.mjs", path], { stdio: "inherit" });
  await page.reload();
  await click("3. Configuration");
  await expect(page.getByLabel("Calls per minute")).toHaveValue("31");
  await click("1. Tools");
  await click("Import your API or MCP blueprint");
  await page.getByLabel("Schema text").fill(
    JSON.stringify({
      tools: [
        {
          name: "read_totals",
          inputSchema: { type: "object", properties: {} },
          outputSchema: {
            type: "object",
            properties: { sales: { type: "number" } },
          },
        },
      ],
    }),
  );
  await click("Import blueprint");
  await expect(page.locator(".cs-tool")).toHaveCount(1);
  await click("Review for AI handoff");
  await expect(page.getByText("Confirm scope & generate")).toBeDisabled();
  await click("2. Field access");
  await page.getByLabel("Public").check();
  await page.getByLabel("Rationale").selectOption("Necessary aggregate");
  await page.getByLabel("Request access").check();
  await click("Review for AI handoff");
  await click("Confirm scope & generate");
  await expect(page.getByLabel("AI coder prompt")).toHaveValue(/read_totals/);
  await expect((await open()).getByLabel("Workspace name")).toBeVisible();
  await click("1. Tools");
  await click("Import your API or MCP blueprint");
  await page.getByLabel("Schema file").setInputFiles("examples/sales.yaml");
  await click("Import blueprint");
  await expect(page.getByText("GET /reports")).toBeVisible();
  await click("Inspect fields");
  await expect(page.getByText("Blocked", { exact: true })).toHaveCount(3);
  console.log(
    "PASS mobile pilot, clipboard, isolation, persistence, GCP, schema import and gating",
  );
} finally {
  await browser.close();
}
