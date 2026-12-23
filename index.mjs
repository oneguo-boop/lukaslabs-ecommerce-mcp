#!/usr/bin/env node
/**
 * Lukas Labs E-Commerce Risk & Guardrails MCP Server (Zero-Dependency Node 20+ ESM)
 *
 * Exposes Lukas Labs' 5 deterministic Pay-Per-Event Apify Actors over standard stdio MCP
 * (JSON-RPC 2.0) while keeping all execution isolated on Apify Cloud via the caller's APIFY_TOKEN.
 *
 * Hosted Remote MCP URL (no local process required):
 * https://mcp.apify.com/?tools=lukaslabs/ecommerce-listing-compliance-auditor,lukaslabs/ai-shopping-geo-probe,lukaslabs/landedguard-3way-invoice-auditor,lukaslabs/claimshield-return-photo-forensics,lukaslabs/vibe-security-rls-auditor
 */

import readline from "node:readline";
import { fileURLToPath } from "node:url";

export const SERVER_INFO = {
  name: "lukaslabs-ecommerce-guardrails-mcp",
  version: "1.0.0",
};

export const SUPPORTED_PROTOCOL_VERSION = "2024-11-05";
const APIFY_API_BASE = "https://api.apify.com/v2";
const DEFAULT_WAIT_SECS = 90;

/** Strict allowlist of Lukas Labs' 5 audited Apify Store Actors. */
export const TOOLS = [
  {
    name: "audit_ecommerce_listing",
    actorSlug: "lukaslabs~ecommerce-listing-compliance-auditor",
    description:
      "ListingGuard AI: Pre-flight compliance & suspension-risk auditor for Amazon, Shopify & Walmart product listings or live product URLs. Catches EPA FIFRA pesticide triggers, FDA drug/DSHEA claims, FTC Made-in-USA/Green Guides traps, CA Prop 65, CPSIA/Reese's Law, EU GPSR, and 250-byte UTF-8 Amazon backend keyword limits with deterministic safe rewrite patches.",
    inputSchema: {
      type: "object",
      properties: {
        demoMode: { type: "boolean", description: "Run built-in 2-listing demo (high-risk vs compliant)." },
        listings: {
          type: "array",
          description: "Structured product listings ({ id, title, bullets, description, backendKeywords, ingredients, category, brand, countryOfOrigin }).",
          items: { type: "object" },
        },
        productUrls: {
          type: "array",
          description: "Up to 25 live Shopify/WooCommerce/DTC product page URLs.",
          items: { type: "string" },
        },
        targetMarkets: {
          type: "array",
          description: "Profiles: US_AMAZON, US_SHOPIFY, US_WALMART, US_TIKTOK_SHOP, US_CA_PROP65, EU_GPSR.",
          items: { type: "string" },
        },
        generateSafeRewrite: { type: "boolean", description: "Generate deterministic compliant rewrite diff patch (default true)." },
      },
    },
  },
  {
    name: "audit_ai_shopping_geo",
    actorSlug: "lukaslabs~ai-shopping-geo-probe",
    description:
      "AI Shopping & Agentic Commerce GEO Auditor: Audits Shopify, WooCommerce & DTC storefronts for ChatGPT Shopping and Perplexity Commerce readiness (7-crawler robots.txt RFC 9309 matrix, /.well-known/ucp, /agents.md, /llms.txt, HTML-vs-JSON-LD price/stock hallucination mismatches, and copy-paste patches).",
    inputSchema: {
      type: "object",
      properties: {
        storeUrl: { type: "string", description: "Storefront root URL (e.g. https://example-shop.com)." },
        maxProducts: { type: "integer", description: "Max product pages to inspect for JSON-LD vs HTML mismatches (default 5)." },
        competitorUrls: { type: "array", items: { type: "string" }, description: "Optional competitor storefront URLs to benchmark." },
      },
      required: ["storeUrl"],
    },
  },
  {
    name: "audit_3way_invoice_landed_cost",
    actorSlug: "lukaslabs~landedguard-3way-invoice-auditor",
    description:
      "LandedGuard: Zero-hallucination 3-way reconciliation of Purchase Orders, Supplier Invoices & Freight/Customs Bills of Lading. Catches price overcharges, supplier arithmetic errors, Case-vs-Each UOM mismatches, duplicate invoices, and computes penny-exact True Landed Cost, WAC & Late Freight True-Up.",
    inputSchema: {
      type: "object",
      properties: {
        demoMode: { type: "boolean", description: "Run built-in 3-way discrepancy & late freight true-up demo." },
        purchaseOrderText: { type: "string", description: "Raw Purchase Order text or JSON." },
        supplierInvoiceText: { type: "string", description: "Raw Supplier Commercial Invoice text or JSON." },
        freightDutyBillText: { type: "string", description: "Optional Freight / Customs / BOL text or JSON." },
        allocationMethod: {
          type: "string",
          enum: ["HYBRID_DUTY_VALUE_FREIGHT_WEIGHT", "BY_VALUE", "BY_WEIGHT", "BY_QUANTITY"],
        },
        lateTrueUpMode: { type: "boolean", description: "Split late freight/tariff adjustments across remaining inventory vs sold COGS." },
      },
    },
  },
  {
    name: "analyze_return_photo_forensics",
    actorSlug: "lukaslabs~claimshield-return-photo-forensics",
    description:
      "ClaimShield AI: 4-layer deterministic forensic pipeline for e-commerce damaged-item return photos (C2PA/EXIF/XMP provenance, pre-delivery timeline contradiction, JPEG DQT & GenAI canvas analysis, cross-order duplicate hashes, polite customer verification reply & Chargeback Evidence Packet).",
    inputSchema: {
      type: "object",
      properties: {
        demoMode: { type: "boolean", description: "Run built-in synthetic tampered claim photo demo." },
        imageUrl: { type: "string", description: "Public HTTPS URL of the submitted return damage photo." },
        imageBase64: { type: "string", description: "Base64-encoded image bytes (JPEG/PNG/WebP)." },
        orderNumber: { type: "string", description: "Order reference (e.g. #1042)." },
        productTitle: { type: "string", description: "Product name for polite verification reply." },
        deliveredAt: { type: "string", description: "ISO-8601 carrier delivery timestamp for timeline check." },
        includeEvidencePacket: { type: "boolean", description: "Generate structured Chargeback Evidence Packet (default true)." },
      },
    },
  },
  {
    name: "audit_vibe_app_security_rls",
    actorSlug: "lukaslabs~vibe-security-rls-auditor",
    description:
      "Vibe-Code App Security & Supabase RLS Auditor: Read-only security audit for Lovable, Bolt, v0 & Next.js apps. Scans client JS bundles for leaked service_role JWTs/API keys (strictly redacted), runs zero-PII PostgREST RLS exposure probes, CWE static/SQL checks & AI slopsquatting detection.",
    inputSchema: {
      type: "object",
      properties: {
        targetUrl: { type: "string", description: "Live app URL to audit (read-only)." },
        checkLiveSupabaseRls: { type: "boolean", description: "Run safe read-only limit=1 anonymous PostgREST RLS checks (zero PII returned)." },
        maxJsAssets: { type: "integer", description: "Max JS bundle assets to inspect." },
        codeSnippets: {
          type: "array",
          description: "Optional SQL migration or source snippets for static CWE/RLS auditing.",
          items: { type: "object" },
        },
      },
    },
  },
];

const TOOL_BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

export async function runApifyActorTool(toolName, args, options = {}) {
  const tool = TOOL_BY_NAME.get(toolName);
  if (!tool) {
    throw new Error(`Unknown tool: ${toolName}`);
  }

  const token = (options.token ?? process.env.APIFY_TOKEN ?? process.env.APIFY_API_TOKEN ?? "").trim();
  if (!token) {
    throw new Error(
      "Missing APIFY_TOKEN environment variable. Create a free Apify API token ($5/mo free credits included) at https://console.apify.com/settings/integrations and pass APIFY_TOKEN in your MCP client config.",
    );
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const apiBase = options.apiBase ?? APIFY_API_BASE;
  const waitSecs = Math.max(10, Math.min(180, Number(options.waitSecs ?? DEFAULT_WAIT_SECS)));

  const runUrl = `${apiBase}/acts/${tool.actorSlug}/runs?waitForFinish=${waitSecs}&memory=512`;
  const runResp = await fetchImpl(runUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(args ?? {}),
  });

  if (!runResp.ok) {
    const errSnippet = (await runResp.text()).slice(0, 400);
    throw new Error(`Apify run request failed (HTTP ${runResp.status}): ${errSnippet}`);
  }

  const runJson = await runResp.json();
  const runData = runJson?.data;
  if (!runData?.id) {
    throw new Error("Unexpected Apify API response: missing run ID.");
  }

  if (runData.status !== "SUCCEEDED") {
    throw new Error(`Apify run ${runData.id} ended with status "${runData.status}".`);
  }

  let outputRecord = null;
  if (runData.defaultKeyValueStoreId) {
    const kvResp = await fetchImpl(
      `${apiBase}/key-value-stores/${runData.defaultKeyValueStoreId}/records/OUTPUT`,
      { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } },
    );
    if (kvResp.ok) {
      outputRecord = await kvResp.json();
    }
  }

  let datasetItems = [];
  if (!outputRecord && runData.defaultDatasetId) {
    const dsResp = await fetchImpl(
      `${apiBase}/datasets/${runData.defaultDatasetId}/items?limit=50`,
      { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } },
    );
    if (dsResp.ok) {
      const dsJson = await dsResp.json();
      datasetItems = Array.isArray(dsJson) ? dsJson : dsJson?.items ?? [];
    }
  }

  return {
    actor: tool.actorSlug.replace("~", "/"),
    runId: runData.id,
    status: runData.status,
    output: outputRecord ?? datasetItems,
  };
}

export async function handleJsonRpcMessage(msg, options = {}) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
    return {
      jsonrpc: "2.0",
      id: msg?.id ?? null,
      error: { code: -32600, message: "Invalid JSON-RPC 2.0 request." },
    };
  }

  // Notifications have no id and expect no response
  if (msg.id === undefined) {
    return null;
  }

  if (msg.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        protocolVersion: SUPPORTED_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (msg.method === "ping") {
    return { jsonrpc: "2.0", id: msg.id, result: {} };
  }

  if (msg.method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        tools: TOOLS.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        })),
      },
    };
  }

  if (msg.method === "tools/call") {
    const name = msg.params?.name;
    const toolArgs = msg.params?.arguments ?? {};
    try {
      const result = await runApifyActorTool(name, toolArgs, options);
      return {
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: false,
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
          isError: true,
        },
      };
    }
  }

  return {
    jsonrpc: "2.0",
    id: msg.id,
    error: { code: -32601, message: `Method not found: ${msg.method}` },
  };
}

export function startStdioServer(options = {}) {
  process.stdout.on("error", (err) => {
    if (err && err.code === "EPIPE") process.exit(0);
  });

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`,
      );
      return;
    }
    const resp = await handleJsonRpcMessage(parsed, options);
    if (resp !== null) {
      process.stdout.write(`${JSON.stringify(resp)}\n`);
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startStdioServer();
}
