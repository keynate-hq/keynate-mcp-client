/**
 * A small, dependency-free client for the Keynate MCP server.
 *
 * Implements the client side of the MCP Streamable HTTP transport
 * (JSON-RPC 2.0) for the three calls most integrations need first:
 * `initialize`, `tools/list`, and `tools/call`.
 */

export interface KeynateMcpClientOptions {
  /** MCP endpoint. Defaults to the public Keynate endpoint. */
  endpoint?: string;
  /** Optional API key, sent as a Bearer token. Keep it in an env var. */
  apiKey?: string;
  /** Custom fetch implementation (useful for tests). */
  fetchImpl?: typeof fetch;
  /** Client identity sent during `initialize`. */
  clientInfo?: { name: string; version: string };
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  [key: string]: unknown;
}

export class McpError extends Error {
  constructor(
    message: string,
    readonly code?: number,
    readonly data?: unknown,
  ) {
    super(message);
    this.name = "McpError";
  }
}

const DEFAULT_ENDPOINT = "https://api.keynate.com/mcp";
const PROTOCOL_VERSION = "2025-03-26";

export class KeynateMcpClient {
  private readonly endpoint: string;
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly clientInfo: { name: string; version: string };
  private sessionId: string | null = null;
  private nextId = 1;

  constructor(options: KeynateMcpClientOptions = {}) {
    this.endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.clientInfo = options.clientInfo ?? {
      name: "keynate-mcp-client",
      version: "0.1.0",
    };
  }

  /** Open a session. Call this before `listTools` or `callTool`. */
  async initialize(): Promise<Record<string, unknown>> {
    const result = await this.request("initialize", {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: this.clientInfo,
    });
    await this.notify("notifications/initialized");
    return result as Record<string, unknown>;
  }

  /** List the tools the server advertises. */
  async listTools(): Promise<McpTool[]> {
    const result = (await this.request("tools/list", {})) as {
      tools?: McpTool[];
    };
    return result.tools ?? [];
  }

  /** Call a tool by name with JSON-serializable arguments. */
  async callTool(
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<unknown> {
    return this.request("tools/call", { name, arguments: args });
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    if (this.sessionId) headers["Mcp-Session-Id"] = this.sessionId;
    return headers;
  }

  private async request(method: string, params: unknown): Promise<unknown> {
    const id = this.nextId++;
    const response = await this.fetchImpl(this.endpoint, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
    const sessionId = response.headers.get("mcp-session-id");
    if (sessionId) this.sessionId = sessionId;
    const message = await readJsonRpcMessage(response, id);
    if (message.error) {
      throw new McpError(message.error.message, message.error.code, message.error.data);
    }
    return message.result;
  }

  private async notify(method: string): Promise<void> {
    await this.fetchImpl(this.endpoint, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ jsonrpc: "2.0", method }),
    });
  }
}

interface JsonRpcMessage {
  id?: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/** Parse a JSON or server-sent-events response and return our reply. */
async function readJsonRpcMessage(
  response: Response,
  expectedId: number,
): Promise<JsonRpcMessage> {
  const text = await response.text();
  if (!response.ok && !text) {
    throw new McpError(`MCP request failed with HTTP ${response.status}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  const candidates: JsonRpcMessage[] = [];
  if (contentType.includes("text/event-stream")) {
    for (const line of text.split("\n")) {
      if (line.startsWith("data:")) {
        try {
          candidates.push(JSON.parse(line.slice(5).trim()));
        } catch {
          // Ignore keep-alive or partial events.
        }
      }
    }
  } else if (text) {
    candidates.push(JSON.parse(text));
  }
  const message =
    candidates.find((candidate) => candidate.id === expectedId) ?? candidates[0];
  if (!message) {
    throw new McpError(`Empty MCP response (HTTP ${response.status})`);
  }
  return message;
}
