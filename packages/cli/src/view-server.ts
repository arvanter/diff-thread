import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PAGE_ENTRY, type PageFile, type PageFiles } from './page-files.js';

export interface ViewServer {
  /** The page's address: `http://127.0.0.1:{port}/{key}/`, with a new key on every start. */
  url: string;
  bound: AddressInfo;
  /** Stops the server and closes every open connection; calling it again does nothing more. */
  stop: () => Promise<void>;
}

const LOOPBACK_HOST = '127.0.0.1';
const KEY_BYTES = 32;

const HttpStatus = {
  ok: 200,
  forbidden: 403,
  notFound: 404,
  methodNotAllowed: 405,
} as const;

type HttpStatus = (typeof HttpStatus)[keyof typeof HttpStatus];

const ReadMethod = { get: 'GET', head: 'HEAD' } as const;

type ReadMethod = (typeof ReadMethod)[keyof typeof ReadMethod];

const READ_METHODS: readonly string[] = Object.values(ReadMethod);

function isReadMethod(method: string | undefined): method is ReadMethod {
  return READ_METHODS.includes(method ?? '');
}

const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
} as const;

interface Guard {
  host: string;
  origin: string;
  key: Buffer;
}

interface Target {
  key: string;
  name: string | undefined;
}

function splitTarget(requestTarget: string): Target | undefined {
  const pathname = requestTarget.split('?', 1)[0] ?? '';
  const match = /^\/([^/]+)(?:\/(.*))?$/.exec(pathname);

  if (match?.[1] === undefined) {
    return undefined;
  }

  return { key: match[1], name: match[2] };
}

function hasKey(candidate: string, key: Buffer): boolean {
  const given = Buffer.from(candidate);

  return given.length === key.length && timingSafeEqual(given, key);
}

function isTrusted(request: IncomingMessage, guard: Guard, target: Target | undefined): boolean {
  const { host, origin } = request.headers;

  return (
    host === guard.host &&
    (origin === undefined || origin === guard.origin) &&
    target !== undefined &&
    hasKey(target.key, guard.key)
  );
}

function answer(response: ServerResponse, status: HttpStatus, file?: PageFile): void {
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    ...(status === HttpStatus.methodNotAllowed ? { Allow: READ_METHODS.join(', ') } : {}),
    ...(file !== undefined ? { 'Content-Type': file.contentType } : {}),
    'Content-Length': file?.body.length ?? 0,
  });
  response.end(file?.body);
}

function handle(request: IncomingMessage, response: ServerResponse, page: ServedPage): void {
  const target = splitTarget(request.url ?? '');

  if (!isTrusted(request, page.guard, target)) {
    answer(response, HttpStatus.forbidden);

    return;
  }

  if (!isReadMethod(request.method)) {
    answer(response, HttpStatus.methodNotAllowed);

    return;
  }

  const name = target?.name === '' ? PAGE_ENTRY : target?.name;
  const file = name === undefined ? undefined : page.files.get(name);

  if (file === undefined) {
    answer(response, HttpStatus.notFound);

    return;
  }

  answer(response, HttpStatus.ok, file);
}

interface ServedPage {
  guard: Guard;
  files: PageFiles;
}

async function listen(server: Server): Promise<AddressInfo> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen({ host: LOOPBACK_HOST, port: 0 }, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const bound = server.address();

  if (bound === null || typeof bound === 'string') {
    throw new Error('the view server is not listening on a TCP port');
  }

  return bound;
}

function stopper(server: Server): () => Promise<void> {
  let stopping: Promise<void> | undefined;

  return async () => {
    stopping ??= new Promise((resolve) => {
      server.close(() => {
        resolve();
      });
      server.closeAllConnections();
    });

    return stopping;
  };
}

export async function startViewServer(files: PageFiles): Promise<ViewServer> {
  const key = randomBytes(KEY_BYTES).toString('base64url');
  const server = createServer();
  const bound = await listen(server);
  const host = `${bound.address}:${String(bound.port)}`;
  const page: ServedPage = {
    guard: { host, origin: `http://${host}`, key: Buffer.from(key) },
    files,
  };

  server.on('request', (request: IncomingMessage, response: ServerResponse) => {
    handle(request, response, page);
  });

  return { url: `http://${host}/${key}/`, bound, stop: stopper(server) };
}
