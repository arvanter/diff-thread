import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  fileAndLine,
  isForAllFiles,
  isForOneFile,
  lookAtAll,
  oneAtATime,
  type OpenFile,
  type PageEditor,
} from './editor-requests.js';
import type { FilesToOpen } from './files-to-open.js';
import { jsonFile, PAGE_ENTRY, type PageFile, type PageFiles } from './page-files.js';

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

const OPEN_METHOD = 'POST';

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

interface Answer {
  status: HttpStatus;
  file?: PageFile;
  /** The methods that work, when this one does not. */
  allow?: readonly string[];
}

interface ServedPage {
  guard: Guard;
  files: PageFiles;
  toOpen: FilesToOpen;
  openFile: OpenFile;
}

function send(response: ServerResponse, { status, file, allow }: Answer): void {
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    ...(allow === undefined ? {} : { Allow: allow.join(', ') }),
    ...(file === undefined ? {} : { 'Content-Type': file.contentType }),
    'Content-Length': file?.body.length ?? 0,
  });
  response.end(file?.body);
}

function notAllowed(...allow: readonly string[]): Answer {
  return { status: HttpStatus.methodNotAllowed, allow };
}

function answerPage(
  method: string | undefined,
  name: string | undefined,
  files: PageFiles,
): Answer {
  if (!isReadMethod(method)) {
    return notAllowed(...READ_METHODS);
  }

  const file = name === undefined ? undefined : files.get(name === '' ? PAGE_ENTRY : name);

  return file === undefined ? { status: HttpStatus.notFound } : { status: HttpStatus.ok, file };
}

async function answerLook(
  { method, socket }: IncomingMessage,
  { toOpen }: ServedPage,
): Promise<Answer> {
  return isReadMethod(method)
    ? {
        status: HttpStatus.ok,
        file: jsonFile(await lookAtAll(toOpen, () => socket.destroyed)),
      }
    : notAllowed(...READ_METHODS);
}

async function answerOpen(
  { method, headers }: IncomingMessage,
  name: string,
  { toOpen, openFile }: ServedPage,
): Promise<Answer> {
  if (method === OPEN_METHOD && headers.origin === undefined) {
    return { status: HttpStatus.forbidden };
  }

  const asked = fileAndLine(name, toOpen);

  if (asked === undefined) {
    return { status: HttpStatus.notFound };
  }

  return method === OPEN_METHOD
    ? { status: HttpStatus.ok, file: jsonFile(await openFile(asked)) }
    : notAllowed(OPEN_METHOD);
}

async function handle(request: IncomingMessage, page: ServedPage): Promise<Answer> {
  const target = splitTarget(request.url ?? '');

  if (!isTrusted(request, page.guard, target)) {
    return { status: HttpStatus.forbidden };
  }

  const name = target?.name;

  if (isForOneFile(name)) {
    return answerOpen(request, name, page);
  }

  return isForAllFiles(name)
    ? answerLook(request, page)
    : answerPage(request.method, name, page.files);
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

export async function startViewServer(files: PageFiles, editor: PageEditor): Promise<ViewServer> {
  const key = randomBytes(KEY_BYTES).toString('base64url');
  const server = createServer();
  const bound = await listen(server);
  const host = `${bound.address}:${String(bound.port)}`;
  const page: ServedPage = {
    guard: { host, origin: `http://${host}`, key: Buffer.from(key) },
    files,
    toOpen: editor.files,
    openFile: oneAtATime(editor),
  };

  server.on('request', (request: IncomingMessage, response: ServerResponse) => {
    handle(request, page)
      .then((answer) => {
        send(response, answer);
      })
      .catch(() => {
        response.destroy();
      });
  });

  return { url: `http://${host}/${key}/`, bound, stop: stopper(server) };
}
