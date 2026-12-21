import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readPageFiles } from '../src/page-files.js';
import { startViewServer, type ViewServer } from '../src/view-server.js';
import { portIsFree } from './helpers/local-server.js';

const PAGE_MARKER = 'PAGE-MARKER';
const ASSET_MARKER = 'ASSET-MARKER';
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

let folder: string;
const started: ViewServer[] = [];

beforeAll(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), 'diffthread-page-'));
  await mkdir(path.join(folder, 'assets'));
  await writeFile(path.join(folder, 'index.html'), `<!doctype html><p>${PAGE_MARKER}</p>`);
  await writeFile(path.join(folder, 'assets', 'app.js'), `console.log('${ASSET_MARKER}');`);
});

afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

afterEach(async () => {
  await Promise.all(started.splice(0).map(async (server) => server.stop()));
});

async function start(): Promise<ViewServer> {
  const server = await startViewServer(await readPageFiles(folder));

  started.push(server);

  return server;
}

interface RawResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

interface RequestParts {
  method: string;
  target: string;
  version: '1.0' | '1.1';
  host?: string;
  origin?: string;
  keepAlive?: boolean;
}

function requestText(parts: RequestParts): string {
  const lines = [`${parts.method} ${parts.target} HTTP/${parts.version}`];

  if (parts.host !== undefined) {
    lines.push(`Host: ${parts.host}`);
  }

  if (parts.origin !== undefined) {
    lines.push(`Origin: ${parts.origin}`);
  }

  if (parts.keepAlive !== true) {
    lines.push('Connection: close');
  }

  return `${lines.join('\r\n')}\r\n\r\n`;
}

function parseResponse(raw: Buffer, bodyless: boolean): RawResponse | undefined {
  const end = raw.indexOf('\r\n\r\n');

  if (end === -1) {
    return undefined;
  }

  const [statusLine = '', ...headerLines] = raw.subarray(0, end).toString('latin1').split('\r\n');
  const headers: Record<string, string> = {};

  for (const line of headerLines) {
    const colon = line.indexOf(':');

    headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }

  const body = raw.subarray(end + 4);
  const length = bodyless ? 0 : Number(headers['content-length'] ?? body.length);

  if (body.length < length) {
    return undefined;
  }

  return { status: Number(statusLine.split(' ')[1]), headers, body: body.toString('utf8') };
}

function readResponse(socket: net.Socket, bodyless = false): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    let raw = Buffer.alloc(0);

    const finish = (): void => {
      const response = parseResponse(raw, bodyless);

      if (response === undefined) {
        reject(new Error(`incomplete response: ${raw.toString('latin1')}`));
      } else {
        resolve(response);
      }
    };

    socket.on('data', (chunk: Buffer) => {
      raw = Buffer.concat([raw, chunk]);

      const response = parseResponse(raw, bodyless);

      if (response !== undefined) {
        socket.off('end', finish);
        resolve(response);
      }
    });
    socket.once('end', finish);
    socket.once('error', reject);
  });
}

function connect(port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: '127.0.0.1', port }, () => resolve(socket));

    socket.once('error', reject);
  });
}

async function send(port: number, parts: RequestParts): Promise<RawResponse> {
  const socket = await connect(port);
  const response = readResponse(socket, parts.method === 'HEAD');

  socket.write(requestText(parts));

  try {
    return await response;
  } finally {
    socket.destroy();
  }
}

function keyOf(server: ViewServer): string {
  return new URL(server.url).pathname.split('/')[1] ?? '';
}

function working(server: ViewServer, version: '1.0' | '1.1' = '1.1'): RequestParts {
  return {
    method: 'GET',
    target: `/${keyOf(server)}/`,
    version,
    host: `127.0.0.1:${String(server.bound.port)}`,
  };
}

function withoutHost(parts: RequestParts): RequestParts {
  const { host: _host, ...rest } = parts;

  return rest;
}

function otherKey(key: string): string {
  return `${key.slice(0, -1)}${key.endsWith('A') ? 'B' : 'A'}`;
}

describe('view server: who may ask', () => {
  it('serves the working request on HTTP/1.1 and 1.0, also with the Origin of the page itself', async () => {
    const server = await start();
    const origin = `http://127.0.0.1:${String(server.bound.port)}`;

    for (const parts of [
      working(server),
      working(server, '1.0'),
      { ...working(server), origin },
      { ...working(server, '1.0'), origin },
    ]) {
      const response = await send(server.bound.port, parts);

      expect(response.status).toBe(200);
      expect(response.body).toContain(PAGE_MARKER);
    }
  });

  it('refuses each request that differs from a working one in one part', async () => {
    const server = await start();
    const port = String(server.bound.port);
    const otherPort = String(server.bound.port === 65535 ? 65534 : server.bound.port + 1);
    const key = keyOf(server);
    const base = working(server);
    const base10 = working(server, '1.0');

    const cases: [string, RequestParts, number][] = [
      ['another host name', { ...base, host: `example.com:${port}` }, 403],
      ['localhost', { ...base, host: `localhost:${port}` }, 403],
      ['another port in Host', { ...base, host: `127.0.0.1:${otherPort}` }, 403],
      ['no Host on HTTP/1.1', withoutHost(base), 400],
      ['no Host on HTTP/1.0', withoutHost(base10), 403],
      ['another Origin', { ...base, origin: 'http://example.com' }, 403],
      ['a null Origin', { ...base, origin: 'null' }, 403],
      ['localhost as Origin', { ...base, origin: `http://localhost:${port}` }, 403],
      ['another port as Origin', { ...base, origin: `http://127.0.0.1:${otherPort}` }, 403],
      ['a wrong key', { ...base, target: `/${otherKey(key)}/` }, 403],
      ['a longer key', { ...base, target: `/${key}A/` }, 403],
      ['no key', { ...base, target: '/' }, 403],
      ['no key before an asset', { ...base, target: '/assets/app.js' }, 403],
      ['a wrong key before an asset', { ...base, target: `/${otherKey(key)}/assets/app.js` }, 403],
    ];

    const wrong: string[] = [];

    for (const [name, parts, status] of cases) {
      const response = await send(server.bound.port, parts);
      const leaked = response.body.includes(PAGE_MARKER) || response.body.includes(ASSET_MARKER);

      if (response.status !== status || leaked) {
        wrong.push(`${name}: ${String(response.status)}${leaked ? ', with page content' : ''}`);
      }
    }

    expect(wrong).toEqual([]);
  });
});

describe('view server: how it listens and answers', () => {
  it('listens on 127.0.0.1 and builds its address from the address and port it is bound to', async () => {
    const server = await start();
    const url = new URL(server.url);

    expect(server.bound.address).toBe('127.0.0.1');
    expect(url.protocol).toBe('http:');
    expect(url.host).toBe(`${server.bound.address}:${String(server.bound.port)}`);
    expect(url.pathname).toMatch(/^\/[A-Za-z0-9_-]{43}\/$/);
  });

  it('makes a new key each time it starts', async () => {
    const first = await start();
    const second = await start();

    expect(keyOf(first)).not.toBe(keyOf(second));
  });

  it('sends the same security headers on the page, an asset and every refusal', async () => {
    const server = await start();
    const base = working(server);
    const answers = [
      await send(server.bound.port, base),
      await send(server.bound.port, { ...base, target: `/${keyOf(server)}/assets/app.js` }),
      await send(server.bound.port, { ...base, target: '/' }),
      await send(server.bound.port, { ...base, target: `/${keyOf(server)}/nothing.js` }),
      await send(server.bound.port, { ...base, method: 'POST' }),
    ];

    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 403, 404, 405]);

    for (const answer of answers) {
      expect(answer.headers['content-security-policy']).toBe(POLICY);
      expect(answer.headers['cache-control']).toBe('no-store');
      expect(answer.headers['x-content-type-options']).toBe('nosniff');
      expect(answer.headers['referrer-policy']).toBe('same-origin');
      expect(
        Object.keys(answer.headers).filter((name) => name.startsWith('access-control-')),
      ).toEqual([]);
    }
  });

  it('answers 404 for names not in the page, .. included, plain and encoded', async () => {
    const server = await start();
    const key = keyOf(server);
    const base = working(server);

    for (const target of [
      `/${key}/missing.js`,
      `/${key}/../${key}/index.html`,
      `/${key}/assets/../index.html`,
      `/${key}/%2e%2e/${key}/index.html`,
      `/${key}/assets%2fapp.js`,
      `/${key}/assets\\app.js`,
    ]) {
      const response = await send(server.bound.port, { ...base, target });

      expect({ target, status: response.status }).toEqual({ target, status: 404 });
      expect(response.body).not.toContain(PAGE_MARKER);
    }
  });

  it('answers 405 to anything but GET and HEAD', async () => {
    const server = await start();
    const base = working(server);

    expect((await send(server.bound.port, { ...base, method: 'POST' })).status).toBe(405);
    expect((await send(server.bound.port, { ...base, method: 'DELETE' })).status).toBe(405);
    expect((await send(server.bound.port, { ...base, method: 'HEAD' })).status).toBe(200);
  });

  it('serves the files of the page by their exact names', async () => {
    const server = await start();
    const key = keyOf(server);
    const base = working(server);

    const page = await send(server.bound.port, { ...base, target: `/${key}/index.html` });
    const asset = await send(server.bound.port, { ...base, target: `/${key}/assets/app.js?v=1` });

    expect(page.body).toContain(PAGE_MARKER);
    expect(page.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(asset.body).toContain(ASSET_MARKER);
    expect(asset.headers['content-type']).toBe('text/javascript; charset=utf-8');
  });
});

describe('view server: stopping', () => {
  it('closes connections left open and frees the port, and a second stop resolves too', async () => {
    const server = await startViewServer(await readPageFiles(folder));
    const port = server.bound.port;
    const idle = await connect(port);
    const used = await connect(port);
    const closed = [idle, used].map(
      async (socket) =>
        new Promise<void>((resolve) => {
          socket.once('error', () => undefined);
          socket.once('close', () => resolve());
        }),
    );

    const answer = readResponse(used);

    used.write(requestText({ ...working(server), keepAlive: true }));
    expect((await answer).status).toBe(200);

    await server.stop();
    await Promise.all(closed);
    await server.stop();

    expect(await portIsFree(port)).toBe(true);
  });
});

describe('page files', () => {
  it('reports a folder without index.html as a page missing from this installation', async () => {
    const empty = await mkdtemp(path.join(os.tmpdir(), 'diffthread-page-'));

    try {
      await writeFile(path.join(empty, 'other.html'), 'x');
      await expect(readPageFiles(empty)).rejects.toThrow(
        'the page is missing from this installation',
      );
      await expect(readPageFiles(path.join(empty, 'absent'))).rejects.toThrow(
        'the page is missing from this installation',
      );
    } finally {
      await rm(empty, { recursive: true, force: true });
    }
  });
});
