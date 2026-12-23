/**
 * Lukas Labs Deterministic Guardrails Playground Engine (Zero-Dependency Browser + Node ESM)
 * Runs 100% locally in browser RAM with zero network calls or uploads.
 */

// ============================================================================
// 1. ListingGuard AI — Amazon / Shopify / Walmart Compliance & 250-Byte Engine
// ============================================================================

const NEGATION_PREFIX = /\b(?:non[-\s]?|not\s+|no\s+|without\s+|free\s+of\s+|un(?:treated|medicated)\s+)$/i;

const LISTING_RULES = [
  {
    id: "EPA_FIFRA_PESTICIDE",
    pack: "EPA FIFRA",
    severity: "BLOCKER",
    pattern: /\b(antibacterial|anti-bacterial|antimicrobial|anti-microbial|antifungal|anti-fungal|antiviral|kills\s+\d{1,3}(?:\.\d+)?%?\s*(?:of\s+)?(?:germs|bacteria|viruses|microbes)|disinfects?|sanitizes?|mold[-\s]?resistant|mildew[-\s]?proof|repels?\s+(?:mosquitoes|insects|bugs|pests))\b/gi,
    reason: "Unregistered pesticidal claims trigger immediate Amazon US EPA FIFRA listing takedowns without an EPA Establishment/Registration Number.",
    safeSuggestion: (m) => (/mold|mildew/i.test(m) ? "quick-drying, easy-to-clean" : /repel/i.test(m) ? "outdoor-ready" : "easy-to-clean, hygienic surface"),
  },
  {
    id: "FDA_DISEASE_DRUG_CLAIM",
    pack: "FDA / DSHEA",
    severity: "BLOCKER",
    pattern: /\b(cures?|heals?|treats?|prevents?\s+(?:cancer|diabetes|arthritis|alzheimer'?s|depression|anxiety|insomnia|inflammation|migraines?|infections?|heart\s+disease)|fda[\s-]?approved|clinically\s+proven\s+to\s+(?:cure|treat|heal|prevent)|eliminates?\s+(?:chronic\s+)?pain)\b/gi,
    reason: "Disease diagnosis, cure, mitigation, treatment, or prevention claims classify consumer goods/supplements as unapproved new drugs under FDA/DSHEA.",
    safeSuggestion: (m) => (/fda/i.test(m) ? "manufactured in an FDA-registered facility" : "supports everyday wellness & comfort"),
  },
  {
    id: "FTC_MADE_IN_USA_GREEN",
    pack: "FTC Truth-in-Advertising",
    severity: "HIGH",
    pattern: /\b(100%\s+made\s+in\s+(?:the\s+)?usa|made\s+in\s+(?:the\s+)?usa\b(?!\s+with\s+(?:global|imported))|100%\s+(?:biodegradable|compostable|eco-friendly|zero[-\s]?carbon)|guaranteed\s+(?:results|forever))\b/gi,
    reason: "Unqualified 'Made in USA' requires 'all or virtually all' US origin (FTC rule); unqualified environmental claims violate FTC Green Guides.",
    safeSuggestion: (m) => (/usa/i.test(m) ? "Designed in the USA with globally sourced materials" : "responsibly sourced materials"),
  },
  {
    id: "AMAZON_PROMO_SUPERLATIVE",
    pack: "Amazon Style Policy",
    severity: "HIGH",
    pattern: /(?:^|(?<=[\s(\[-]))(#1\s*(?:rated|best\s*seller|choice)?|best\s+seller\b|top\s+rated\b|free\s+shipping\b|100%\s+satisfaction\s+guaranteed\b|cheapest\b|lowest\s+price\b)/gi,
    reason: "Amazon prohibits promotional phrases, unverified rankings (#1 Rated, Best Seller), and pricing/shipping claims inside titles and bullets.",
    safeSuggestion: () => "",
  },
  {
    id: "SAFETY_PROP65_BATTERY_GAP",
    pack: "Prop 65 / CPSIA / Reese's Law",
    severity: "MEDIUM",
    pattern: /\b(button\s+cell|coin\s+battery|cr2032|lithium\s+coin|small\s+magnets?|neodymium\s+magnets?|lead\s+crystal)\b/gi,
    reason: "Triggers mandatory US Reese's Law (button-cell battery), CPSIA choking/magnet warning, or CA Prop 65 disclosure checks prior to publishing.",
    safeSuggestion: (m) => `${m} (include mandatory Reese's Law / CPSIA safety warning)`,
  },
];

const BACKEND_PROHIBITED = new Set(["best", "cheap", "cheapest", "free", "shipping", "amazon", "prime", "sale", "discount", "new", "top", "rated", "guaranteed"]);

export function utf8ByteLength(str) {
  return new TextEncoder().encode(str || "").length;
}

export function auditListing({ title = "", bullets = "", backendKeywords = "" }) {
  const combined = [
    { field: "title", text: title },
    { field: "bullets", text: bullets },
  ];
  const findings = [];
  let rewriteTitle = title;
  let rewriteBullets = bullets;

  for (const { field, text } of combined) {
    if (!text) continue;
    for (const rule of LISTING_RULES) {
      rule.pattern.lastIndex = 0;
      let match;
      while ((match = rule.pattern.exec(text)) !== null) {
        const prefix = text.slice(Math.max(0, match.index - 22), match.index);
        if (NEGATION_PREFIX.test(prefix)) continue;
        // Skip safety warning flag if warning already present
        if (rule.id === "SAFETY_PROP65_BATTERY_GAP" && /warning|choking|keep\s+out\s+of\s+reach|prop\s*65/i.test(text)) {
          continue;
        }
        const matchedText = match[0];
        const replacement = rule.safeSuggestion(matchedText);
        findings.push({
          ruleId: rule.id,
          pack: rule.pack,
          severity: rule.severity,
          field,
          matched: matchedText,
          reason: rule.reason,
          safeAlternative: replacement || "(remove promotional phrase)",
        });
        if (rule.id !== "SAFETY_PROP65_BATTERY_GAP") {
          const escaped = matchedText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const rx = new RegExp(escaped, "i");
          if (field === "title") rewriteTitle = rewriteTitle.replace(rx, replacement).replace(/\s{2,}/g, " ").replace(/^[\s,;-]+|[\s,;-]+$/g, "");
          if (field === "bullets") rewriteBullets = rewriteBullets.replace(rx, replacement).replace(/\s{2,}/g, " ");
        }
      }
    }
  }

  // Amazon 250-byte backend search terms check (< 250 bytes => max 249 bytes)
  const rawBytes = utf8ByteLength(backendKeywords.trim());
  const hasCommas = /,/.test(backendKeywords);
  const rawTokens = backendKeywords
    .toLowerCase()
    .replace(/[,;|]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const seen = new Set();
  const duplicates = [];
  const prohibitedFound = [];
  const cleanTokens = [];
  for (const tok of rawTokens) {
    if (seen.has(tok)) {
      duplicates.push(tok);
      continue;
    }
    seen.add(tok);
    if (BACKEND_PROHIBITED.has(tok)) {
      prohibitedFound.push(tok);
      continue;
    }
    cleanTokens.push(tok);
  }

  // Fit clean tokens strictly under 250 UTF-8 bytes
  let safeBackend = "";
  for (const tok of cleanTokens) {
    const candidate = safeBackend ? `${safeBackend} ${tok}` : tok;
    if (utf8ByteLength(candidate) <= 249) safeBackend = candidate;
  }

  if (rawBytes >= 250) {
    findings.push({
      ruleId: "AMAZON_BACKEND_250_BYTE_OVERFLOW",
      pack: "Amazon Search Indexing",
      severity: "HIGH",
      field: "backendKeywords",
      matched: `${rawBytes} UTF-8 bytes (limit: 249)`,
      reason: "Amazon silently drops the ENTIRE backend search_terms field from indexing when UTF-8 length reaches 250+ bytes.",
      safeAlternative: `Trimmed to ${utf8ByteLength(safeBackend)} bytes`,
    });
  }
  if (hasCommas) {
    findings.push({
      ruleId: "AMAZON_BACKEND_COMMAS_WASTE",
      pack: "Amazon Search Indexing",
      severity: "LOW",
      field: "backendKeywords",
      matched: "Comma separators detected",
      reason: "Commas waste UTF-8 bytes in Amazon backend search terms; use single spaces only.",
      safeAlternative: "Space-separated tokens",
    });
  }
  if (duplicates.length > 0) {
    findings.push({
      ruleId: "AMAZON_BACKEND_DUPLICATES",
      pack: "Amazon Search Indexing",
      severity: "LOW",
      field: "backendKeywords",
      matched: [...new Set(duplicates)].slice(0, 6).join(", "),
      reason: "Repeated words waste backend keyword byte budget without boosting rank.",
      safeAlternative: "Deduplicated tokens",
    });
  }
  if (prohibitedFound.length > 0) {
    findings.push({
      ruleId: "AMAZON_BACKEND_PROHIBITED_TERMS",
      pack: "Amazon Search Indexing",
      severity: "MEDIUM",
      field: "backendKeywords",
      matched: prohibitedFound.join(", "),
      reason: "Subjective/promotional words (best, cheap, free, amazon, prime) violate Amazon backend keyword guidelines.",
      safeAlternative: "Removed prohibited words",
    });
  }

  const blockers = findings.filter((f) => f.severity === "BLOCKER").length;
  const highs = findings.filter((f) => f.severity === "HIGH").length;
  const riskScore = Math.min(100, blockers * 42 + highs * 20 + findings.filter((f) => f.severity === "MEDIUM").length * 10 + findings.filter((f) => f.severity === "LOW").length * 4);
  const verdict = blockers > 0 ? "DO_NOT_PUBLISH" : highs > 0 ? "NEEDS_REVISION" : findings.length > 0 ? "MINOR_WARNINGS" : "PASS";

  return {
    verdict,
    riskScore,
    findings,
    backendStats: {
      rawBytes,
      safeBytes: utf8ByteLength(safeBackend),
      limitBytes: 249,
      overflow: rawBytes >= 250,
    },
    safeRewrite: {
      title: rewriteTitle,
      bullets: rewriteBullets,
      backendKeywords: safeBackend,
    },
  };
}

// ============================================================================
// 2. ClaimShield AI — 4-Layer Deterministic Binary Return Photo Forensics
// ============================================================================

const ANNEX_K_LUMA_ZIGZAG = [
  16,11,12,14,12,10,16,14,13,14,18,17,16,19,24,40,
  26,24,22,22,24,49,35,37,29,40,58,51,61,60,57,51,
  56,55,64,72,92,78,64,68,87,69,55,56,80,109,81,87,
  95,98,103,104,103,62,77,113,121,112,100,120,92,101,103,99,
];

const CANONICAL_GENAI_DIMS = new Set([
  "1024x1024", "1024x1536", "1536x1024", "1024x1792", "1792x1024",
  "1344x768", "768x1344", "896x1152", "1152x896", "1280x1280", "512x512",
]);

export function scaleAnnexK(quality) {
  const q = Math.max(1, Math.min(100, Math.round(quality)));
  const scale = q < 50 ? Math.floor(5000 / q) : 200 - q * 2;
  return ANNEX_K_LUMA_ZIGZAG.map((b) => Math.max(1, Math.min(255, Math.floor((b * scale + 50) / 100))));
}

function matchAnnexK(table64) {
  let bestQ = 0;
  let bestMae = Infinity;
  for (let q = 1; q <= 100; q++) {
    const ref = scaleAnnexK(q);
    let err = 0;
    for (let i = 0; i < 64; i++) err += Math.abs(table64[i] - ref[i]);
    const mae = err / 64;
    if (mae < bestMae) {
      bestMae = mae;
      bestQ = q;
    }
  }
  return { quality: bestQ, mae: Number(bestMae.toFixed(2)), isAnnexK: bestMae <= 1.25 };
}

function bytesToLatin1(bytes) {
  let out = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return out;
}

export function buildSyntheticTamperedJpeg() {
  // Real minimal JPEG with APP1 EXIF (pre-delivery timestamp), APP11 C2PA JUMBF, Annex-K Q=85 DQT, SOF0 1024x1024, SOS + EOI
  const parts = [];
  const push = (arr) => parts.push(new Uint8Array(arr));
  const seg = (markerLo, payloadBytes) => {
    const len = payloadBytes.length + 2;
    push([0xff, markerLo, (len >> 8) & 0xff, len & 0xff]);
    push(payloadBytes);
  };
  const enc = (s) => new TextEncoder().encode(s);

  push([0xff, 0xd8]); // SOI
  // APP1 EXIF with DateTimeOriginal before delivery + software marker
  seg(0xe1, enc("Exif\0\0II*\0\x08\0\0\0Software: OpenAI GPT-Image-1 Edit | DateTimeOriginal: 2026:12:18 09:14:22"));
  // APP11 JUMBF C2PA Content Credentials marker
  seg(0xeb, enc("JP\0\0jumbc2pa.assertions/c2pa.actions/trainedAlgorithmicMedia/OpenAI"));
  // DQT (Annex-K Q=85 luminance table)
  const q85 = scaleAnnexK(85);
  const dqtPayload = new Uint8Array(65);
  dqtPayload[0] = 0x00; // precision 0, table id 0
  dqtPayload.set(q85, 1);
  seg(0xdb, dqtPayload);
  // SOF0 1024x1024
  seg(0xc0, new Uint8Array([8, 0x04, 0x00, 0x04, 0x00, 1, 1, 0x11, 0]));
  // Minimal SOS + EOI
  seg(0xda, new Uint8Array([1, 1, 0, 0, 63, 0]));
  push([0x00, 0xff, 0xd9]); // EOI
  const total = parts.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of parts) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

export function buildSyntheticCleanPhoneJpeg() {
  // Minimal JPEG with hardware ISP non-Annex-K DQT, Apple iPhone camera EXIF after delivery, non-GenAI 4032x3024 aspect
  const parts = [];
  const push = (arr) => parts.push(new Uint8Array(arr));
  const seg = (markerLo, payloadBytes) => {
    const len = payloadBytes.length + 2;
    push([0xff, markerLo, (len >> 8) & 0xff, len & 0xff]);
    push(payloadBytes);
  };
  const enc = (s) => new TextEncoder().encode(s);

  push([0xff, 0xd8]);
  seg(0xe1, enc("Exif\0\0MM\0*\0\0\0\x08Make: Apple | Model: iPhone 16 Pro | DateTimeOriginal: 2026:12:22 15:42:10"));
  // Proprietary smartphone ISP-like DQT (diverges strongly from Annex-K)
  const customDqt = new Uint8Array(65);
  customDqt[0] = 0x00;
  for (let i = 0; i < 64; i++) customDqt[i + 1] = Math.min(255, 2 + ((i * 7) % 19) + Math.floor(i / 4));
  seg(0xdb, customDqt);
  // SOF0 4032x3024 (0x0BC4 x 0x0FC0)
  seg(0xc0, new Uint8Array([8, 0x0b, 0xd0, 0x0f, 0xc0, 1, 1, 0x11, 0]));
  seg(0xda, new Uint8Array([1, 1, 0, 0, 63, 0]));
  push([0x00, 0xff, 0xd9]);
  const total = parts.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of parts) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

export async function analyzeReturnPhotoBinary(uint8, { deliveredAt = "", orderNumber = "#1042", productTitle = "Ceramic Mug" } = {}) {
  const bytes = uint8 instanceof Uint8Array ? uint8 : new Uint8Array(uint8);
  let sha256Hex = "unavailable";
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    sha256Hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  let format = "UNKNOWN";
  let width = null;
  let height = null;
  const signals = [];
  let hasCameraExif = false;
  let exifDateTime = null;
  let dqtInfo = null;
  let dqtCount = 0;
  let trailingAfterEoi = 0;
  let c2paDetected = false;
  let aiSigDetected = false;

  const AI_MARKER_RX = /\b(trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|OpenAI|GPT-Image|DALL[\s-]?E|Midjourney|Stable\s*Diffusion|ComfyUI|Adobe\s*Firefly|Gemini|Imagen|SynthID|Flux\.1|Photoshop\s+Generative)\b/i;
  const CAMERA_RX = /\b(Apple|iPhone|Samsung|SM-[A-Z0-9]+|Google\s+Pixel|Canon|Nikon|SONY|FUJIFILM|Xiaomi|OPPO|HUAWEI|OnePlus)\b/i;

  // JPEG parser
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = "JPEG";
    let pos = 2;
    let eoiPos = -1;
    while (pos + 3 < bytes.length) {
      if (bytes[pos] !== 0xff) {
        pos++;
        continue;
      }
      while (pos < bytes.length && bytes[pos] === 0xff) pos++;
      if (pos >= bytes.length) break;
      const marker = bytes[pos++];
      if (marker === 0xd9) {
        eoiPos = pos;
        break;
      }
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) continue;
      if (pos + 2 > bytes.length) break;
      const segLen = (bytes[pos] << 8) | bytes[pos + 1];
      const segStart = pos + 2;
      const segEnd = Math.min(bytes.length, pos + segLen);
      const segBytes = bytes.subarray(segStart, segEnd);

      if (marker === 0xe1 || marker === 0xeb || marker === 0xed || marker === 0xfe) {
        const text = bytesToLatin1(segBytes);
        if (marker === 0xeb && (/c2pa/i.test(text) || /jumb/i.test(text))) {
          c2paDetected = true;
          signals.push({
            code: "C2PA_APP11_JUMBF_PROVENANCE",
            severity: /trainedAlgorithmicMedia|OpenAI|Firefly|Gemini/i.test(text) ? "CRITICAL" : "HIGH",
            detail: `JPEG APP11 JUMBF C2PA provenance box found${/trainedAlgorithmicMedia/i.test(text) ? " with trainedAlgorithmicMedia AI assertion" : ""}.`,
          });
        }
        const aiMatch = text.match(AI_MARKER_RX);
        if (aiMatch) {
          aiSigDetected = true;
          signals.push({
            code: "EXPLICIT_AI_SIGNATURE",
            severity: "CRITICAL",
            detail: `Explicit AI generator/editor marker detected in metadata segment (0xFF${marker.toString(16).toUpperCase()}): "${aiMatch[0]}".`,
          });
        }
        if (marker === 0xe1) {
          if (CAMERA_RX.test(text)) hasCameraExif = true;
          const dtMatch = text.match(/(20\d{2}):(\d{2}):(\d{2})\s+(\d{2}:\d{2}:\d{2})/);
          if (dtMatch && !exifDateTime) {
            exifDateTime = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}T${dtMatch[4]}Z`;
          }
        }
        if (marker === 0xed && /Photoshop/i.test(text)) {
          signals.push({
            code: "PHOTOSHOP_IRB_APP13",
            severity: "HIGH",
            detail: "JPEG APP13 Photoshop IRB editing block present.",
          });
        }
      } else if (marker === 0xdb) {
        dqtCount++;
        let qOff = 0;
        while (qOff < segBytes.length) {
          const pqTq = segBytes[qOff++];
          const precision = pqTq >> 4;
          const tableId = pqTq & 0x0f;
          const tableLen = precision === 0 ? 64 : 128;
          if (qOff + tableLen > segBytes.length) break;
          if (precision === 0 && tableId === 0 && !dqtInfo) {
            dqtInfo = matchAnnexK(segBytes.subarray(qOff, qOff + 64));
          }
          qOff += tableLen;
        }
      } else if (marker === 0xc0 || marker === 0xc2) {
        if (segBytes.length >= 5) {
          height = (segBytes[1] << 8) | segBytes[2];
          width = (segBytes[3] << 8) | segBytes[4];
        }
      } else if (marker === 0xda) {
        // Scan for EOI 0xFFD9
        for (let k = segEnd; k < bytes.length - 1; k++) {
          if (bytes[k] === 0xff && bytes[k + 1] === 0xd9) {
            eoiPos = k + 2;
            break;
          }
        }
        break;
      }
      pos = segEnd;
    }

    if (eoiPos > 0 && bytes.length - eoiPos > 16) {
      trailingAfterEoi = bytes.length - eoiPos;
      signals.push({
        code: "TRAILING_BYTES_AFTER_EOI",
        severity: "MEDIUM",
        detail: `${trailingAfterEoi} trailing bytes found after JPEG EOI (0xFFD9) — possible re-save or spliced container.`,
      });
    }
    if (dqtInfo?.isAnnexK) {
      signals.push({
        code: "ANNEX_K_SOFTWARE_DQT",
        severity: hasCameraExif ? "LOW" : "MEDIUM",
        detail: `Luminance DQT matches standard ITU-T Annex-K Q≈${dqtInfo.quality} (MAE=${dqtInfo.mae}) typical of libjpeg/Pillow/AI web encoders rather than native smartphone ISP.`,
      });
    }
    if (dqtCount > 2) {
      signals.push({
        code: "MULTIPLE_DQT_SEGMENTS",
        severity: "LOW",
        detail: `${dqtCount} DQT segments detected (common in re-encoded/edited JPEGs).`,
      });
    }
  } else if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    // PNG chunk walker
    format = "PNG";
    width = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
    height = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
    let pos = 8;
    while (pos + 12 <= bytes.length) {
      const len = ((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>> 0;
      const type = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
      const dataStart = pos + 8;
      const dataEnd = Math.min(bytes.length, dataStart + len);
      if (type === "tEXt" || type === "iTXt" || type === "caBX" || type === "eXIf") {
        const text = bytesToLatin1(bytes.subarray(dataStart, dataEnd));
        if (type === "caBX" || /c2pa/i.test(text)) {
          c2paDetected = true;
          signals.push({ code: "PNG_CABX_C2PA", severity: "CRITICAL", detail: `PNG ${type} chunk contains C2PA provenance metadata.` });
        }
        const aiMatch = text.match(AI_MARKER_RX);
        if (aiMatch) {
          aiSigDetected = true;
          signals.push({ code: "PNG_AI_GENERATOR_TEXT", severity: "CRITICAL", detail: `PNG ${type} metadata contains AI generator signature: "${aiMatch[0]}".` });
        }
        if (CAMERA_RX.test(text)) hasCameraExif = true;
      }
      if (type === "IEND") break;
      pos = dataEnd + 4;
    }
  } else if (bytes.length >= 12 && bytesToLatin1(bytes.subarray(0, 4)) === "RIFF" && bytesToLatin1(bytes.subarray(8, 12)) === "WEBP") {
    format = "WEBP";
    const text = bytesToLatin1(bytes.subarray(0, Math.min(bytes.length, 65536)));
    if (/c2pa/i.test(text)) {
      c2paDetected = true;
      signals.push({ code: "WEBP_C2PA_CHUNK", severity: "CRITICAL", detail: "WebP container contains C2PA provenance data." });
    }
    const aiMatch = text.match(AI_MARKER_RX);
    if (aiMatch) {
      aiSigDetected = true;
      signals.push({ code: "WEBP_AI_SIGNATURE", severity: "CRITICAL", detail: `WebP metadata contains AI marker "${aiMatch[0]}".` });
    }
    if (CAMERA_RX.test(text)) hasCameraExif = true;
  }

  if (!hasCameraExif) {
    signals.push({
      code: "NO_CAMERA_EXIF",
      severity: "LOW",
      detail: "No smartphone camera Make/Model EXIF found (note: WhatsApp/iMessage also strip EXIF, so this alone never flags as tampered).",
    });
  }

  if (width && height && CANONICAL_GENAI_DIMS.has(`${width}x${height}`) && !hasCameraExif) {
    signals.push({
      code: "CANONICAL_GENAI_CANVAS",
      severity: "MEDIUM",
      detail: `Exact ${width}×${height} canonical generative-AI output canvas with no smartphone camera EXIF.`,
    });
  }

  if (exifDateTime && deliveredAt) {
    const capMs = Date.parse(exifDateTime);
    const delMs = Date.parse(deliveredAt);
    if (Number.isFinite(capMs) && Number.isFinite(delMs) && capMs < delMs - 14 * 3600 * 1000) {
      signals.push({
        code: "PRE_DELIVERY_TIMESTAMP_CONTRADICTION",
        severity: "CRITICAL",
        detail: `EXIF DateTimeOriginal (${exifDateTime}) is >14h BEFORE carrier delivery (${deliveredAt}).`,
      });
    }
  }

  // Deterministic score with Hard-Evidence Floor Invariant
  let score = 0;
  for (const s of signals) {
    if (s.severity === "CRITICAL") score += 45;
    else if (s.severity === "HIGH") score += 25;
    else if (s.severity === "MEDIUM") score += 15;
    else score += 8;
  }
  const hasHardEvidence = c2paDetected || aiSigDetected || signals.some((s) => s.code === "PRE_DELIVERY_TIMESTAMP_CONTRADICTION");
  if (hasHardEvidence) score = Math.max(score, 78);
  if (!hasHardEvidence && signals.every((s) => s.code === "NO_CAMERA_EXIF" || s.code === "ANNEX_K_SOFTWARE_DQT")) {
    score = Math.min(score, 42); // Conservative cap for messaging-app stripped photos
  }
  score = Math.min(100, score);

  const verdict = score >= 75 ? "LIKELY_AI_TAMPERED" : score >= 35 ? "MANUAL_REVIEW" : "LIKELY_AUTHENTIC";
  const politeReply =
    verdict === "LIKELY_AUTHENTIC"
      ? `Hi there — thanks for sending the photo for order ${orderNumber} (${productTitle}). Everything looks clear on our side and we're moving ahead with your resolution right away.`
      : `Hi there — thank you for reaching out about order ${orderNumber} (${productTitle}). To file our carrier transit-damage insurance claim, our shipping partner requires a quick 5-second video clip showing the damaged item next to the shipping box (or a small slip of paper with "${orderNumber}" written on it). As soon as you reply with that short clip, we'll process your replacement or refund right away!`;

  return {
    format,
    sizeBytes: bytes.length,
    dimensions: width && height ? `${width}×${height}` : "unknown",
    sha256: sha256Hex,
    hasCameraExif,
    exifDateTime,
    dqtInfo,
    fraudRiskScore: score,
    verdict,
    signals,
    politeReply,
  };
}

// ============================================================================
// 3. AI Shopping GEO — RFC 9309 7-AI-Crawler robots.txt Matrix
// ============================================================================

export const AI_CRAWLERS = [
  { name: "OAI-SearchBot", weight: 20, role: "ChatGPT Search & ChatGPT Shopping index" },
  { name: "ChatGPT-User", weight: 18, role: "Live ChatGPT browsing agent (real-time price/stock)" },
  { name: "PerplexityBot", weight: 18, role: "Perplexity Shopping & product citation cards" },
  { name: "GPTBot", weight: 14, role: "OpenAI catalog understanding crawler" },
  { name: "ClaudeBot", weight: 12, role: "Anthropic product research & recommendations" },
  { name: "Google-Extended", weight: 10, role: "Gemini / Google AI Shopping grounding" },
  { name: "Applebot-Extended", weight: 8, role: "Apple Intelligence / Siri commerce grounding" },
];

export function auditRobotsTxt(robotsContent, testPath = "/products/sample-item") {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  for (const rawLine of (robotsContent || "").split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      if (val) cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else if (key === "allow" || key === "disallow") {
      if (!cur) {
        cur = { agents: ["*"], rules: [] };
        groups.push(cur);
      }
      cur.rules.push({ directive: key, path: val });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }

  const patternMatches = (pattern, path) => {
    if (!pattern) return false;
    const endAnchored = pattern.endsWith("$");
    const core = endAnchored ? pattern.slice(0, -1) : pattern;
    const rxStr = "^" + core.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + (endAnchored ? "$" : "");
    return new RegExp(rxStr).test(path);
  };

  let score = 0;
  const matrix = AI_CRAWLERS.map((bot) => {
    const botLow = bot.name.toLowerCase();
    const exactGroups = groups.filter((g) => g.agents.includes(botLow));
    const applicable = exactGroups.length > 0 ? exactGroups : groups.filter((g) => g.agents.includes("*"));
    const rules = applicable.flatMap((g) => g.rules).filter((r) => r.path !== "");
    let bestLen = -1;
    let bestDir = "allow";
    let matchedRule = "(default allow)";
    for (const r of rules) {
      if (patternMatches(r.path, testPath)) {
        const len = r.path.length;
        if (len > bestLen || (len === bestLen && r.directive === "allow")) {
          bestLen = len;
          bestDir = r.directive;
          matchedRule = `${r.directive === "allow" ? "Allow" : "Disallow"}: ${r.path}`;
        }
      }
    }
    const allowed = bestDir === "allow";
    if (allowed) score += bot.weight;
    return { ...bot, allowed, matchedRule, sourceGroup: exactGroups.length > 0 ? bot.name : applicable.length > 0 ? "*" : "none" };
  });

  const blockedBots = matrix.filter((m) => !m.allowed);
  const patch = blockedBots.length
    ? [
        "# Recommended AI Shopping GEO robots.txt patch (Lukas Labs)",
        ...blockedBots.map((b) => `User-agent: ${b.name}\nAllow: /products/\nAllow: /collections/\nAllow: /llms.txt\n`),
      ].join("\n")
    : "# All 7 AI shopping crawlers are allowed on product pages.";

  return { score, testPath, matrix, blockedCount: blockedBots.length, patch };
}

// ============================================================================
// 4. LandedGuard — Integer-Cents 3-Way PO / Invoice / BOL & Late Freight Engine
// ============================================================================

export function audit3WayReconciliation(doc) {
  const po = doc?.po || [];
  const inv = doc?.invoice || [];
  const bol = doc?.bol || {};
  const freightCents = Math.round((Number(doc?.freightUsd || 0) + Number(doc?.dutyUsd || 0)) * 100);
  const soldRatio = Math.max(0, Math.min(1, Number(doc?.alreadySoldRatio ?? 0)));

  const poBySku = new Map(po.map((l) => [String(l.sku).toUpperCase(), l]));
  const issues = [];
  let totalAtRiskCents = 0;
  let totalBaseUnits = 0;
  let totalInvoiceCents = 0;

  for (const line of inv) {
    const sku = String(line.sku).toUpperCase();
    const qty = Number(line.qty || 0);
    const pack = Math.max(1, Number(line.packSize || 1));
    const unitCents = Math.round(Number(line.unitPriceUsd || 0) * 100);
    const billedTotalCents = Math.round(Number(line.lineTotalUsd || 0) * 100);
    const expectedLineCents = Math.round(qty * unitCents);
    totalInvoiceCents += billedTotalCents;

    if (Math.abs(expectedLineCents - billedTotalCents) > 1) {
      const delta = billedTotalCents - expectedLineCents;
      totalAtRiskCents += Math.abs(delta);
      issues.push({
        type: "ARITHMETIC_CHECKSUM_ERROR",
        sku,
        deltaUsd: Number((delta / 100).toFixed(2)),
        detail: `${sku}: ${qty} × $${(unitCents / 100).toFixed(2)} = $${(expectedLineCents / 100).toFixed(2)}, but invoice billed $${(billedTotalCents / 100).toFixed(2)}.`,
      });
    }

    const invBaseQty = qty * pack;
    const invBaseUnitCents = unitCents / pack;
    totalBaseUnits += invBaseQty;

    const poLine = poBySku.get(sku);
    if (!poLine) {
      totalAtRiskCents += billedTotalCents;
      issues.push({
        type: "UNORDERED_SKU",
        sku,
        deltaUsd: Number((billedTotalCents / 100).toFixed(2)),
        detail: `${sku} appears on invoice ($${(billedTotalCents / 100).toFixed(2)}) with no matching PO line.`,
      });
      continue;
    }

    const poPack = Math.max(1, Number(poLine.packSize || 1));
    const poBaseQty = Number(poLine.qty || 0) * poPack;
    const poBaseUnitCents = Math.round(Number(poLine.unitPriceUsd || 0) * 100) / poPack;

    if (Math.abs(invBaseUnitCents - poBaseUnitCents) >= 0.5) {
      const overCents = Math.round((invBaseUnitCents - poBaseUnitCents) * invBaseQty);
      if (overCents > 0) totalAtRiskCents += overCents;
      issues.push({
        type: poPack !== pack ? "UOM_NORMALIZED_PRICE_OVERCHARGE" : "UNIT_PRICE_OVERCHARGE",
        sku,
        deltaUsd: Number((overCents / 100).toFixed(2)),
        detail: `${sku}: Normalized to base-each (${poBaseQty} PO vs ${invBaseQty} INV). PO=$${(poBaseUnitCents / 100).toFixed(2)}/ea vs Invoice=$${(invBaseUnitCents / 100).toFixed(2)}/ea → delta $${(overCents / 100).toFixed(2)}.`,
      });
    }
    if (invBaseQty !== poBaseQty) {
      issues.push({
        type: "QUANTITY_VARIANCE",
        sku,
        deltaUsd: Number((((invBaseQty - poBaseQty) * poBaseUnitCents) / 100).toFixed(2)),
        detail: `${sku}: PO ordered ${poBaseQty} base units, supplier invoiced ${invBaseQty} base units.`,
      });
    }
  }

  if (bol.invoicedCartons && bol.receivedCartons && bol.invoicedCartons !== bol.receivedCartons) {
    issues.push({
      type: "BOL_CARTON_SHORTAGE",
      sku: "SHIPMENT",
      deltaUsd: 0,
      detail: `Commercial Invoice claims ${bol.invoicedCartons} cartons, but Carrier BOL confirms ${bol.receivedCartons} cartons (${bol.invoicedCartons - bol.receivedCartons} short).`,
    });
  }

  const cogsTrueUpCents = Math.round(freightCents * soldRatio);
  const onHandAssetCents = freightCents - cogsTrueUpCents;
  const verdict = totalAtRiskCents >= 2500 || issues.some((i) => i.type === "BOL_CARTON_SHORTAGE") ? "BLOCK_PAYMENT" : issues.length > 0 ? "REVIEW" : "APPROVE";

  return {
    verdict,
    totalInvoiceUsd: Number((totalInvoiceCents / 100).toFixed(2)),
    totalAtRiskUsd: Number((totalAtRiskCents / 100).toFixed(2)),
    issues,
    landedCost: {
      totalFreightDutyUsd: Number((freightCents / 100).toFixed(2)),
      perUnitOverheadUsd: totalBaseUnits > 0 ? Number((freightCents / 100 / totalBaseUnits).toFixed(4)) : 0,
      soldCogsTrueUpUsd: Number((cogsTrueUpCents / 100).toFixed(2)),
      onHandInventoryAdjUsd: Number((onHandAssetCents / 100).toFixed(2)),
    },
  };
}

// ============================================================================
// 5. Vibe-Code Security & Supabase RLS — Static Bundle & SQL Policy Auditor
// ============================================================================

function redactSecret(val) {
  if (!val || val.length <= 10) return "[REDACTED]";
  return `${val.slice(0, 6)}...${val.slice(-4)}`;
}

export function auditVibeSecuritySnippet(code = "") {
  const findings = [];

  // 1. JWT / Supabase service_role detection (strictly redacted)
  const jwtRx = /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
  let m;
  while ((m = jwtRx.exec(code)) !== null) {
    const raw = m[0];
    let role = "unknown";
    try {
      const payloadB64 = raw.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const jsonStr = typeof atob === "function" ? atob(payloadB64) : Buffer.from(payloadB64, "base64").toString("utf8");
      const parsed = JSON.parse(jsonStr);
      role = parsed.role || "unknown";
    } catch {
      role = "unknown";
    }
    if (role === "service_role") {
      findings.push({
        ruleId: "SUPABASE_SERVICE_ROLE_JWT_LEAK",
        severity: "CRITICAL",
        matched: redactSecret(raw),
        detail: "Supabase `service_role` JWT found in client/code snippet — bypasses ALL Row Level Security policies!",
        fix: "Rotate the service_role key immediately in Supabase Dashboard and move all admin DB calls to server-side Edge Functions.",
      });
    }
  }

  // 2. High-risk provider secret keys
  const secretRules = [
    { id: "OPENAI_API_KEY_LEAK", rx: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g, name: "OpenAI API key" },
    { id: "STRIPE_LIVE_SECRET_LEAK", rx: /\bsk_live_[A-Za-z0-9]{16,}\b/g, name: "Stripe live secret key" },
    { id: "AWS_ACCESS_KEY_LEAK", rx: /\bAKIA[0-9A-Z]{16}\b/g, name: "AWS IAM Access Key ID" },
  ];
  for (const sr of secretRules) {
    sr.rx.lastIndex = 0;
    while ((m = sr.rx.exec(code)) !== null) {
      findings.push({
        ruleId: sr.id,
        severity: "CRITICAL",
        matched: redactSecret(m[0]),
        detail: `Hardcoded ${sr.name} exposed in frontend/source snippet (redacted).`,
        fix: `Revoke and rotate the ${sr.name}, and load it strictly from server-side environment variables.`,
      });
    }
  }

  // 3. SQL CREATE TABLE without ENABLE ROW LEVEL SECURITY
  const createdTables = [];
  const tblRx = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/gi;
  while ((m = tblRx.exec(code)) !== null) createdTables.push(m[1]);
  for (const tbl of [...new Set(createdTables)]) {
    const rlsRx = new RegExp(`ALTER\\s+TABLE\\s+(?:public\\.)?"?${tbl}"?\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, "i");
    if (!rlsRx.test(code)) {
      findings.push({
        ruleId: "SUPABASE_TABLE_MISSING_RLS",
        severity: "CRITICAL",
        matched: `public.${tbl}`,
        detail: `Table "${tbl}" is created without \`ENABLE ROW LEVEL SECURITY\` — PostgREST exposes all rows publicly via the anon key.`,
        fix: `ALTER TABLE public."${tbl}" ENABLE ROW LEVEL SECURITY;\nCREATE POLICY "${tbl}_owner_select" ON public."${tbl}" FOR SELECT TO authenticated USING (auth.uid() = user_id);`,
      });
    }
  }

  // 4. Permissive USING (true) / WITH CHECK (true) policies
  const permRx = /CREATE\s+POLICY\s+"?([^"\n]+)"?\s+ON\s+(?:public\.)?"?([a-zA-Z0-9_]+)"?[\s\S]{0,180}?(?:USING|WITH\s+CHECK)\s*\(\s*true\s*\)/gi;
  while ((m = permRx.exec(code)) !== null) {
    findings.push({
      ruleId: "PERMISSIVE_RLS_USING_TRUE",
      severity: "HIGH",
      matched: `${m[2]} (${m[1].trim()})`,
      detail: `Policy "${m[1].trim()}" on table "${m[2]}" uses unconditional \`true\`, allowing cross-tenant data access.`,
      fix: `Replace USING (true) with owner-scoped predicate: USING (auth.uid() = user_id).`,
    });
  }

  const criticals = findings.filter((f) => f.severity === "CRITICAL").length;
  const highs = findings.filter((f) => f.severity === "HIGH").length;
  const verdict = criticals > 0 ? "CRITICAL_EXPOSURE" : highs > 0 ? "HIGH_RISK" : "CLEAN";
  return { verdict, findings, criticals, highs };
}
