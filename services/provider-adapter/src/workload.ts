import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { WorkloadClient, WorkloadInput, WorkloadResponse } from "./types.ts";

/**
 * Deterministic workload client for unit tests. No network calls.
 */
export class DeterministicWorkloadClient implements WorkloadClient {
  private failureEvery: number;
  private latencyMs: number;
  calls = 0;

  constructor(options: { failureEvery?: number; latencyMs?: number } = {}) {
    this.failureEvery = options.failureEvery ?? 0;
    this.latencyMs = options.latencyMs ?? 5;
  }

  async execute(input: WorkloadInput): Promise<WorkloadResponse> {
    this.calls += 1;
    const ok = this.failureEvery === 0 || this.calls % this.failureEvery !== 0;
    const outputHash = createHash("sha256")
      .update(`${input.jobId}:${input.serviceType}:${input.index}:${ok}`)
      .digest("hex");
    return {
      ok,
      statusCode: ok ? 200 : 503,
      latencyMs: this.latencyMs + (input.index % 3),
      outputHash,
    };
  }
}

/** A fixed-format invoice extraction workload served over HTTP. */
export function createOpenAICompatServer(): Server {
  return createServer((req, res) => {
    const reply = (status: number, body: object) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.method !== "POST" || req.url !== "/v1/chat/completions") {
      reply(404, { error: "not found" });
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size <= 8_192) chunks.push(chunk);
    });
    req.on("end", () => {
      if (size > 8_192) {
        reply(413, { error: "request is too large" });
        return;
      }
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          messages?: Array<{ content?: string }>;
        };
        const invoice = body.messages?.[0]?.content ?? "";
        const fields = parseInvoice(invoice);
        reply(200, { choices: [{ message: { role: "assistant", content: JSON.stringify(fields) } }] });
      } catch {
        reply(422, { error: "expected an invoice with ID, Vendor and Total USD fields" });
      }
    });
  });
}

function parseInvoice(invoice: string) {
  const id = /^ID: ([A-Z0-9-]+)\r?$/m.exec(invoice)?.[1];
  const vendor = /^Vendor: ([^\r\n]+)\r?$/m.exec(invoice)?.[1];
  const total = /^Total USD: (\d+\.\d{2})\r?$/m.exec(invoice)?.[1];
  if (!id || !vendor || !total) throw new Error("invalid invoice");
  return { id, vendor, total };
}

/** Runs the fixed invoice corpus against an OpenAI-compatible extraction API. */
export class HttpWorkloadClient implements WorkloadClient {
  private readonly endpoint: string;

  constructor(endpoint: string) {
    this.endpoint = new URL(endpoint).href;
  }

  async execute(input: WorkloadInput): Promise<WorkloadResponse> {
    const started = performance.now();
    const id = `INV-${input.index + 1}`;
    const vendor = input.index % 2 === 0 ? "Acme Supplies" : "Northwind Labs";
    const total = `${42 + input.index}.00`;
    const invoice = `ID: ${id}\nVendor: ${vendor}\nTotal USD: ${total}`;
    let statusCode = 0;
    let outputHash = "";
    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": `${input.jobId}:${input.index}`,
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          model: input.serviceType,
          messages: [{ role: "user", content: invoice }],
          temperature: 0,
        }),
      });
      statusCode = response.status;
      if (response.ok) {
        const body = await response.json();
        const fields = JSON.parse(body.choices[0].message.content);
        if (fields.id === id && fields.vendor === vendor && fields.total === total) {
          outputHash = createHash("sha256").update(JSON.stringify({ id, vendor, total })).digest("hex");
        }
      }
    } catch {
      // Transport and invalid responses both count as failed attempts.
    }
    return {
      ok: outputHash !== "",
      statusCode,
      latencyMs: Math.round((performance.now() - started) * 100) / 100,
      outputHash,
    };
  }
}
