# Lukas Labs E-Commerce Risk & Guardrails MCP Server

A zero-dependency Model Context Protocol (MCP) server exposing **5 deterministic, zero-hallucination Pay-Per-Event Apify Actors** built for e-commerce operators, AI copywriting/ops agents, and full-stack developers.

Connect via **Hosted Remote Streamable HTTP (no local install)** or run locally over **stdio** with Node.js 20+.

## Available Tools

| MCP Tool | Apify Actor (`lukaslabs/*`) | What It Does | Pay-Per-Event Pricing |
| --- | --- | --- | --- |
| `audit_ecommerce_listing` | [`ecommerce-listing-compliance-auditor`](https://apify.com/lukaslabs/ecommerce-listing-compliance-auditor) | Pre-flight Amazon/Shopify/Walmart listing audit: EPA FIFRA pesticide triggers, FDA drug/DSHEA claims, FTC Made-in-USA/Green Guides, CA Prop 65, CPSIA/Reese's Law, EU GPSR, 250-byte UTF-8 backend keyword checks + deterministic safe rewrites | `$0.02` / listing · `$0.01` / rewrite patch |
| `audit_ai_shopping_geo` | [`ai-shopping-geo-probe`](https://apify.com/lukaslabs/ai-shopping-geo-probe) | Audits Shopify/WooCommerce/DTC stores for ChatGPT Shopping & Perplexity Commerce: 7 AI crawler `robots.txt` matrix, `/.well-known/ucp`, `/agents.md`, `/llms.txt`, HTML-vs-JSON-LD price/stock mismatch checks | `$0.02` / store · `$0.005` / product page |
| `audit_3way_invoice_landed_cost` | [`landedguard-3way-invoice-auditor`](https://apify.com/lukaslabs/landedguard-3way-invoice-auditor) | 3-way reconciliation of Purchase Orders, Supplier Invoices & BOLs: arithmetic checksums, Case-vs-Each UOM normalization, duplicate invoice detection, True Landed Cost, WAC & Late Freight True-Up | `$0.02` parse · `$0.05` match · `$0.03` landed cost |
| `analyze_return_photo_forensics` | [`claimshield-return-photo-forensics`](https://apify.com/lukaslabs/claimshield-return-photo-forensics) | 4-layer deterministic forensics for damaged-item return photos: C2PA/EXIF/XMP binary inspection, pre-delivery timeline contradiction, JPEG DQT/GenAI canvas signals, cross-order hashes & Chargeback Evidence Packets | `$0.02` / photo · `$0.05` / evidence packet |
| `audit_vibe_app_security_rls` | [`vibe-security-rls-auditor`](https://apify.com/lukaslabs/vibe-security-rls-auditor) | Read-only security audit for Lovable, Bolt, v0 & Next.js apps: client JS secret leak scan (strictly redacted), zero-PII PostgREST RLS probes, CWE static/SQL checks & AI slopsquatting detection | `$0.02` / audit · `$0.005` / RLS probe · `$0.002` / dep |

## Option 1: Hosted Remote MCP (Recommended — Zero Local Process)

Connect Claude Desktop, Cursor, Windsurf, or any Streamable HTTP MCP client directly to the hosted Apify MCP endpoint:

```json
{
  "mcpServers": {
    "lukaslabs-ecommerce-guardrails": {
      "url": "https://mcp.apify.com/?tools=lukaslabs/ecommerce-listing-compliance-auditor,lukaslabs/ai-shopping-geo-probe,lukaslabs/landedguard-3way-invoice-auditor,lukaslabs/claimshield-return-photo-forensics,lukaslabs/vibe-security-rls-auditor",
      "headers": {
        "Authorization": "Bearer YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

## Option 2: Local stdio MCP Server (Node.js 20+, Zero Dependencies)

```bash
git clone https://github.com/oneguo-boop/lukaslabs-ecommerce-mcp.git
cd lukaslabs-ecommerce-mcp
npm test
```

Add to your MCP client config (`claude_desktop_config.json` or `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "lukaslabs-ecommerce-guardrails": {
      "command": "node",
      "args": ["/absolute/path/to/lukaslabs-ecommerce-mcp/index.mjs"],
      "env": {
        "APIFY_TOKEN": "YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

> Get a free Apify API token (includes `$5/month` in free platform credits) at [console.apify.com/settings/integrations](https://console.apify.com/settings/integrations).

## Links & Support

- Catalog & Docs: [https://lukaslabs.top/actors](https://lukaslabs.top/actors)
- Apify Creator Storefront: [https://apify.com/lukaslabs](https://apify.com/lukaslabs)
- Support: `support@lukaslabs.top`
- License: MIT
