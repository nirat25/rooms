import { marked } from "marked";
import { noStore, persistenceErrorResponse, persistenceRepository, requiredString, sessionAccountId } from "../phase9";
import {
  conversionErrorCode,
  ConversionInputError,
  orchestrateConversion,
  type ConversionSource,
  type ConvertResponse,
} from "@/server/conversion/orchestrate";

const STREAM_HEADERS = {
  "Content-Type": "application/x-ndjson; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

function isStreamRequest(request: Request): boolean {
  return request.headers.get("accept")?.includes("application/x-ndjson") ?? false;
}

/** The route never accepts a caller-provided room/document ID: conversion is pre-persistence. */
async function authorizeConversion(request: Request): Promise<Response | { workspaceId: string }> {
  const accountId = await sessionAccountId();
  if (!accountId) return noStore({ error: "unauthorized" }, 401);
  const workspaceId = requiredString(new URL(request.url).searchParams.get("workspaceId"));
  if (!workspaceId) return noStore({ error: "invalid_request" }, 400);
  const workspaces = await (await persistenceRepository()).listWorkspaces(accountId);
  if (!workspaces.some((workspace) => workspace.id === workspaceId && workspace.ownerAccountId === accountId)) {
    return noStore({ error: "forbidden" }, 403);
  }
  return { workspaceId };
}

async function prepareSource(request: Request, mock: boolean): Promise<ConversionSource> {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const value = formData.get("file");
    if (!(value instanceof File) || value.size === 0) throw new ConversionInputError();
    const fileName = value.name || "uploaded-doc";
    const buffer = Buffer.from(await value.arrayBuffer());
    if (mock) return { kind: "raw-html", html: buffer.toString("utf-8"), fileName };
    if (/\.html?$/i.test(fileName)) return { kind: "raw-html", html: buffer.toString("utf-8"), fileName };
    if (/\.md$/i.test(fileName)) return { kind: "raw-html", html: await marked.parse(buffer.toString("utf-8")), fileName };
    return { kind: "docx", buffer, fileName };
  }

  if (contentType.includes("application/json")) {
    const body: unknown = await request.json();
    const record = typeof body === "object" && body !== null && !Array.isArray(body)
      ? body as Record<string, unknown>
      : null;
    if (!record || typeof record.gdocHtml !== "string" || record.gdocHtml.trim() === "") throw new ConversionInputError();
    const fileName = typeof record.fileName === "string" && record.fileName.trim() ? record.fileName.trim() : "gdoc-paste";
    return mock
      ? { kind: "raw-html", html: record.gdocHtml, fileName }
      : { kind: "gdoc-html", html: record.gdocHtml, fileName };
  }

  throw new ConversionInputError();
}

function streamResponse(source: ConversionSource, request: Request, mock: boolean): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let lastSequence = 0;
      const emit = (event: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        await orchestrateConversion({
          source,
          mock,
          signal: request.signal,
          onEvent: (event) => {
            lastSequence = event.sequence;
            emit(event);
          },
        });
      } catch (error) {
        // The stream protocol intentionally exposes only a small opaque code.
        emit({ schemaVersion: 1, type: "error", sequence: lastSequence + 1, code: conversionErrorCode(error) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { status: 200, headers: STREAM_HEADERS });
}

/**
 * Conversion is one shared pre-persistence orchestration for ordinary JSON and streamed NDJSON.
 * The latter merely observes the same real boundaries; it does not run a separate timed path.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const authorization = await authorizeConversion(request);
    if (authorization instanceof Response) return authorization;
    const mock = process.env.MOCK_AI === "true";
    let source: ConversionSource;
    try {
      source = await prepareSource(request, mock);
    } catch (error) {
      if (error instanceof ConversionInputError) return noStore({ error: "invalid_request" }, 400);
      return noStore({ error: "conversion_failed" }, 422);
    }

    if (isStreamRequest(request)) return streamResponse(source, request, mock);

    try {
      const result: ConvertResponse = await orchestrateConversion({ source, mock, signal: request.signal });
      return noStore(result, 200, { "X-Content-Type-Options": "nosniff" });
    } catch (error) {
      return noStore({ error: conversionErrorCode(error) }, error instanceof ConversionInputError ? 400 : 422, {
        "X-Content-Type-Options": "nosniff",
      });
    }
  } catch (error) {
    return persistenceErrorResponse(error);
  }
}
