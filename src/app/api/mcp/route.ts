import { NextResponse } from "next/server";
import { checkAccessToken, originOf, resourceMetadataUrl } from "@/lib/oauth";
import { INSTRUCTIONS, TOOLS, type ToolResult } from "@/lib/mcp/tools";

/**
 * Argus MCP server (Streamable HTTP, stateless, JSON responses).
 * Add https://<argus domain>/api/mcp as a custom connector in Claude; sign-in is OAuth with the admin password.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const reply = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

function unauthorized(req: Request, invalid: boolean) {
  const meta = resourceMetadataUrl(originOf(req));
  return NextResponse.json(
    { error: invalid ? "invalid_token" : "unauthorized", error_description: "Sign in to Argus to use this connector." },
    { status: 401, headers: { "www-authenticate": `Bearer resource_metadata="${meta}"${invalid ? `, error="invalid_token"` : ""}, scope="argus"` } },
  );
}

async function handle(msg: Rpc, origin: string): Promise<unknown | null> {
  const isNotification = msg.id === undefined;
  if (typeof msg.method !== "string") return isNotification ? null : rpcError(msg.id, -32600, "Invalid request");
  if (isNotification) return null; // notifications/initialized, cancelled, ...
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion || "");
      return reply(msg.id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "argus", title: "Argus", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply(msg.id, {});
    case "tools/list":
      return reply(msg.id, { tools: TOOLS.map(({ run: _run, ...t }) => { void _run; return t; }) });
    case "tools/call": {
      const name = String(msg.params?.name || "");
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return rpcError(msg.id, -32602, `Unknown tool: ${name}`);
      const args = (msg.params?.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {}) as Record<string, unknown>;
      let result: ToolResult;
      try {
        result = await tool.run(args, { origin });
      } catch (e) {
        result = { content: [{ type: "text", text: `Argus error: ${e instanceof Error ? e.message : String(e)}` }], isError: true };
      }
      return reply(msg.id, result);
    }
    case "resources/list":
      return reply(msg.id, { resources: [] });
    case "prompts/list":
      return reply(msg.id, { prompts: [] });
    default:
      return rpcError(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return unauthorized(req, false);
  if (!(await checkAccessToken(token))) return unauthorized(req, true);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(rpcError(null, -32700, "Parse error"), { status: 400 });
  }
  const origin = originOf(req);
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]) as Rpc[];
  const out = (await Promise.all(msgs.map((m) => handle(m, origin)))).filter((x) => x !== null);
  if (!out.length) return new NextResponse(null, { status: 202 });
  return NextResponse.json(batch ? out : out[0], { headers: { "cache-control": "no-store" } });
}

/** No server-to-client stream: this server only answers requests. */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth) return unauthorized(req, false);
  return new NextResponse(null, { status: 405, headers: { allow: "POST" } });
}

export async function DELETE() {
  return new NextResponse(null, { status: 405, headers: { allow: "POST" } });
}
