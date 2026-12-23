import test from "node:test";
import assert from "node:assert/strict";
import { handleJsonRpcMessage, TOOLS, SERVER_INFO, SUPPORTED_PROTOCOL_VERSION } from "../index.mjs";

test("initialize returns valid MCP protocol version and server info", async () => {
  const resp = await handleJsonRpcMessage({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1.0" } },
  });
  assert.equal(resp.result.protocolVersion, SUPPORTED_PROTOCOL_VERSION);
  assert.deepEqual(resp.result.serverInfo, SERVER_INFO);
});

test("tools/list exposes all 4 Lukas Labs e-commerce tools with valid JSON schemas", async () => {
  const resp = await handleJsonRpcMessage({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
  assert.equal(resp.result.tools.length, 4);
  assert.deepEqual(
    resp.result.tools.map((t) => t.name),
    TOOLS.map((t) => t.name),
  );
  for (const t of resp.result.tools) {
    assert.equal(t.inputSchema.type, "object");
    assert.ok(t.description.length > 40);
  }
});

test("tools/call rejects unknown tools cleanly without leaking secrets", async () => {
  const resp = await handleJsonRpcMessage(
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "nonexistent_tool", arguments: {} } },
    { token: "secret_token_should_not_appear" },
  );
  assert.equal(resp.result.isError, true);
  assert.match(resp.result.content[0].text, /Unknown tool/);
  assert.doesNotMatch(resp.result.content[0].text, /secret_token_should_not_appear/);
});

test("tools/call invokes allowlisted Apify Actor and returns OUTPUT JSON", async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, method: init?.method ?? "GET", auth: init?.headers?.Authorization });
    if (url.includes("/acts/lukaslabs~ecommerce-listing-compliance-auditor/runs")) {
      return new Response(
        JSON.stringify({
          data: {
            id: "run-123",
            status: "SUCCEEDED",
            defaultKeyValueStoreId: "kv-456",
            defaultDatasetId: "ds-789",
          },
        }),
        { status: 201 },
      );
    }
    if (url.includes("/key-value-stores/kv-456/records/OUTPUT")) {
      return new Response(JSON.stringify({ totals: { listingsAudited: 2, blocked: 1 } }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  const resp = await handleJsonRpcMessage(
    {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "audit_ecommerce_listing", arguments: { demoMode: true } },
    },
    { token: "apify_api_test123", fetchImpl: mockFetch },
  );

  assert.equal(resp.result.isError, false);
  const payload = JSON.parse(resp.result.content[0].text);
  assert.equal(payload.actor, "lukaslabs/ecommerce-listing-compliance-auditor");
  assert.equal(payload.runId, "run-123");
  assert.equal(payload.output.totals.listingsAudited, 2);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].auth, "Bearer apify_api_test123");
});

test("notifications without id return null", async () => {
  const resp = await handleJsonRpcMessage({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(resp, null);
});
