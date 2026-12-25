# Lukas Labs E-Commerce Risk & Guardrails MCP Server

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-oneguo-boop-lukaslabs-ecommerce-mcp-786f6905/badge.svg)](https://www.tensorblock.co/mcp/servers/github-oneguo-boop-lukaslabs-ecommerce-mcp-786f6905)
[![Lukas Labs E-Commerce MCP server on Glama](https://glama.ai/mcp/servers/oneguo-boop/lukaslabs-ecommerce-mcp/badges/score.svg)](https://glama.ai/mcp/servers/oneguo-boop/lukaslabs-ecommerce-mcp)

A zero-dependency Model Context Protocol (MCP) server exposing **4 deterministic, zero-hallucination Pay-Per-Event Apify Actors** built specifically for e-commerce operators, marketplace compliance teams, and AI merchandising/ops agents.

- **Free Zero-Signup Interactive Playground (Main Site, 100% Browser RAM)**: [lukaslabs.top/playground](https://lukaslabs.top/playground) · [GitHub Pages Mirror](https://oneguo-boop.github.io/lukaslabs-ecommerce-mcp/)
- **Glama MCP Listing & Inspector**: [glama.ai/mcp/servers/oneguo-boop/lukaslabs-ecommerce-mcp](https://glama.ai/mcp/servers/oneguo-boop/lukaslabs-ecommerce-mcp) (browse all 4 tools, check quality score, and test online via [MCP Inspector](https://glama.ai/mcp/inspector))
- **Standalone App Security & Supabase RLS MCP**: [oneguo-boop/lukaslabs-vibe-security-mcp](https://github.com/oneguo-boop/lukaslabs-vibe-security-mcp)

Connect via **Hosted Remote Streamable HTTP (no local install)** or run locally over **stdio** with Node.js 20+ via `npx`.

## Available Tools (4 E-Commerce Guardrails)

| MCP Tool | Apify Actor (`lukaslabs/*`) | What It Does | Pay-Per-Event Pricing |
| --- | --- | --- | --- |
| `audit_ecommerce_listing` | [`ecommerce-listing-compliance-auditor`](https://apify.com/lukaslabs/ecommerce-listing-compliance-auditor) | Pre-flight Amazon/Shopify/Walmart listing audit: EPA FIFRA pesticide triggers, FDA drug/DSHEA claims, FTC Made-in-USA/Green Guides, CA Prop 65, CPSIA/Reese's Law, EU GPSR, 250-byte UTF-8 backend keyword checks + deterministic safe rewrites | `$0.02` / listing · `$0.01` / rewrite patch |
| `audit_ai_shopping_geo` | [`ai-shopping-geo-probe`](https://apify.com/lukaslabs/ai-shopping-geo-probe) | Audits Shopify/WooCommerce/DTC stores for ChatGPT Shopping & Perplexity Commerce: 7 AI crawler `robots.txt` matrix, `/.well-known/ucp`, `/agents.md`, `/llms.txt`, HTML-vs-JSON-LD price/stock mismatch checks | `$0.02` / store · `$0.005` / product page |
| `audit_3way_invoice_landed_cost` | [`landedguard-3way-invoice-auditor`](https://apify.com/lukaslabs/landedguard-3way-invoice-auditor) | 3-way reconciliation of Purchase Orders, Supplier Invoices & BOLs: arithmetic checksums, Case-vs-Each UOM normalization, duplicate invoice detection, True Landed Cost, WAC & Late Freight True-Up | `$0.02` parse · `$0.05` match · `$0.03` landed cost |
| `analyze_return_photo_forensics` | [`claimshield-return-photo-forensics`](https://apify.com/lukaslabs/claimshield-return-photo-forensics) | 4-layer deterministic forensics for damaged-item return photos: C2PA/EXIF/XMP binary inspection, pre-delivery timeline contradiction, JPEG DQT/GenAI canvas signals, cross-order hashes & Chargeback Evidence Packets | `$0.02` / photo · `$0.05` / evidence packet |

## Setup

> Required credential: `APIFY_TOKEN` — get a free Apify API token (includes `$5/month` in free platform credits) at [console.apify.com/settings/integrations](https://console.apify.com/settings/integrations).

### Option 1: Hosted Remote Streamable HTTP (Recommended — Zero Local Process)

Connect Claude Desktop, Cursor, Windsurf, or any Streamable HTTP MCP client directly to the full 4-tool hosted Apify MCP endpoint:

```json
{
  "mcpServers": {
    "lukaslabs-ecommerce-guardrails": {
      "url": "https://mcp.apify.com/?tools=lukaslabs/ecommerce-listing-compliance-auditor%2Clukaslabs/ai-shopping-geo-probe%2Clukaslabs/landedguard-3way-invoice-auditor%2Clukaslabs/claimshield-return-photo-forensics",
      "headers": {
        "Authorization": "Bearer YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

### Option 2: Canonical Local stdio Setup (`npx`, Node.js 20+, Zero Dependencies)

Run directly via `npx` with no manual clone step:

```bash
APIFY_TOKEN=YOUR_APIFY_TOKEN npx -y github:oneguo-boop/lukaslabs-ecommerce-mcp
```

Add to your MCP client config (`claude_desktop_config.json` or `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "lukaslabs-ecommerce-guardrails": {
      "command": "npx",
      "args": ["-y", "github:oneguo-boop/lukaslabs-ecommerce-mcp"],
      "env": {
        "APIFY_TOKEN": "YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

Or run from a local clone and verify with `npm test`:

```bash
git clone https://github.com/oneguo-boop/lukaslabs-ecommerce-mcp.git
cd lukaslabs-ecommerce-mcp
npm test
```

## Separate Application-Security Actor

Lukas Labs also publishes an unrelated application-security Actor, [`lukaslabs/vibe-security-rls-auditor`](https://apify.com/lukaslabs/vibe-security-rls-auditor) (read-only client JS secret leak scan & Supabase PostgREST RLS audit). It is intentionally excluded from this e-commerce server and can be connected standalone via `https://mcp.apify.com/?tools=lukaslabs/vibe-security-rls-auditor`.

## Links & Support

- Catalog & Docs: [https://lukaslabs.top/actors](https://lukaslabs.top/actors)
- Apify Creator Storefront: [https://apify.com/lukaslabs](https://apify.com/lukaslabs)
- Support: `support@lukaslabs.top`
- License: MIT
