// A very small HTTP layer over node:http: routing, JSON bodies, error answers.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppError } from '../contract/errors.ts';

const MAX_BODY_BYTES = 100_000;

export interface ApiRequest {
  method: string;
  path: string;
  params: Record<string, string>;
  headers: IncomingMessage['headers'];
  /** The parsed JSON body, or undefined when the request had none. */
  body: unknown;
}

export type Reply = { status: number; json: unknown } | { status: number; html: string };

export type Handler = (request: ApiRequest) => Reply | Promise<Reply>;

interface Route {
  method: string;
  pattern: RegExp;
  paramNames: string[];
  handler: Handler;
}

export class Router {
  readonly #routes: Route[] = [];

  /** Registers a handler. Path segments that start with `:` become params, for example `/api/events/:eventId`. */
  add(method: string, path: string, handler: Handler): void {
    const paramNames: string[] = [];
    const pattern = path.replace(/:([A-Za-z]+)/g, (_match, name: string) => {
      paramNames.push(name);
      return '([^/]+)';
    });
    this.#routes.push({ method, pattern: new RegExp(`^${pattern}$`), paramNames, handler });
  }

  /** Answers one request. Never throws: every failure becomes a JSON error answer. */
  async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let reply: Reply;
    try {
      reply = await this.#dispatch(req);
    } catch (error) {
      if (error instanceof AppError) {
        reply = { status: error.status, json: error.toBody() };
      } else {
        console.error(error);
        reply = { status: 500, json: { error: { code: 'internal_error', message: 'Something went wrong' } } };
      }
    }
    if ('html' in reply) {
      res.writeHead(reply.status, { 'content-type': 'text/html; charset=utf-8' });
      res.end(reply.html);
    } else {
      res.writeHead(reply.status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(reply.json));
    }
  }

  async #dispatch(req: IncomingMessage): Promise<Reply> {
    const method = req.method ?? 'GET';
    const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    for (const route of this.#routes) {
      if (route.method !== method) continue;
      const match = route.pattern.exec(path);
      if (!match) continue;
      const params: Record<string, string> = {};
      route.paramNames.forEach((name, index) => {
        params[name] = decodeURIComponent(match[index + 1] ?? '');
      });
      const body = await readJsonBody(req);
      return route.handler({ method, path, params, headers: req.headers, body });
    }
    throw new AppError('not_found', `No route for ${method} ${path}`);
  }
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new AppError('invalid_request', 'The request body is too large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AppError('invalid_request', 'The request body is not valid JSON');
  }
}

/** Reads a header that must appear once. */
export function header(request: ApiRequest, name: string): string | undefined {
  const value = request.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

/** Reads a path parameter that the route pattern guarantees is present. */
export function param(request: ApiRequest, name: string): string {
  const value = request.params[name];
  if (value === undefined) throw new Error(`Route has no :${name} parameter`);
  return value;
}
