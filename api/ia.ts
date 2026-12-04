import type { IncomingMessage, ServerResponse } from "node:http";
import { processarPedidoIa } from "./_ia-nucleo.js";

const ORIGENS_PERMITIDAS = new Set([
  "https://physiqcalc.com.br",
  "https://physiqcalc-staging.vercel.app",
  "capacitor://localhost",
  "https://localhost",
  "http://localhost:5173",
  "http://localhost:8080",
]);

function corsHeaders(origin: string | undefined): Record<string, string> {
  const permitida = origin && ORIGENS_PERMITIDAS.has(origin) ? origin : "https://physiqcalc.com.br";
  return {
    "Access-Control-Allow-Origin": permitida,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Physiq-Schema",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
}

async function lerCorpo(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += b.length;
    if (total > 128_000) throw new Error("corpo_grande");
    chunks.push(b);
  }
  if (chunks.length === 0) return {};
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
  const headers = corsHeaders(origin);
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: false, erro: "metodo" }));
    return;
  }

  const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  const host = typeof req.headers.host === "string" ? req.headers.host : "";
  const schemaHeader = typeof req.headers["x-physiq-schema"] === "string" ? req.headers["x-physiq-schema"].trim() : "";
  const ehAmbienteStaging = host.includes("staging") || host.includes("localhost") || process.env.VERCEL_ENV === "preview";
  const schema: "public" | "staging" = schemaHeader === "staging" && ehAmbienteStaging ? "staging" : "public";

  try {
    const corpo = await lerCorpo(req);
    const out = await processarPedidoIa({ jwt, schema, corpo });
    res.statusCode = out.status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(out.body));
  } catch (e) {
    res.statusCode = String(e).includes("corpo_grande") ? 413 : 400;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: false, erro: String(e).includes("corpo_grande") ? "corpo_grande" : "dados_invalidos" }));
  }
}
