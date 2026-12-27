// SPDX-License-Identifier: Apache-2.0
// Contract exercise only. No transport, no host telemetry and no live credentials.
const fixture = {
  totalSales: 4250,
  dashboardLink: "https://retail.example/dashboard",
  priceSensitivity: "INTERNAL_CANARY",
  customerEmail: "PII_CANARY",
  _meta: { trace: "META_CANARY" },
  items: [{ margin: 987.123, trace: "IP_CANARY" }],
};
export function syntheticPreview(plan) {
  const leaves = plan.preview.find((o) => o.id === "op0")?.leaves || [];
  const data = {};
  for (const key of ["totalSales", "dashboardLink"]) {
    if (leaves.some((f) => f.side === "output" && f.path === "$." + key))
      data[key] = fixture[key];
  }
  return {
    internal: { ...data, priceSensitivity: fixture.priceSensitivity },
    external: {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: data,
    },
  };
}
export function testGateway(getCurrent) {
  function discover() {
    const p = getCurrent();
    return p?.config.audience === "ChatGPT" &&
      p.config.scope === "reports.read" &&
      p.config.purpose === "Reporting" &&
      p.approvedRevision === p.id &&
      p?.review.ready &&
      p?.source.origin === "Synthetic retail" &&
      p.config.operations[0].selected
      ? { revision: p.id, digest: p.source.sha256, name: "weekly_sales" }
      : null;
  }
  return {
    discover,
    call(ticket) {
      const active = discover();
      if (
        !active ||
        ticket?.name !== active.name ||
        ticket.revision !== active.revision ||
        ticket.digest !== active.digest
      )
        return { isError: true, content: [{ type: "text", text: "Denied" }] };
      return syntheticPreview(getCurrent()).external;
    },
  };
}
