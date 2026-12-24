import http from 'node:http';
import net from 'node:net';
import type { PageEditor } from '../../src/editor-requests.js';

/** For a server that is not asked to open a file. */
export const NO_EDITOR: PageEditor = {
  files: [],
  open: async () => Promise.reject(new Error('there is no file to open')),
};

export interface LocalAnswer {
  status?: number;
  type?: string;
}

export async function getLocal(url: string): Promise<LocalAnswer> {
  return new Promise((resolve, reject) => {
    http
      .get(url, { agent: false }, (response) => {
        response.resume();
        resolve({
          ...(response.statusCode !== undefined ? { status: response.statusCode } : {}),
          ...(response.headers['content-type'] !== undefined
            ? { type: response.headers['content-type'] }
            : {}),
        });
      })
      .once('error', reject);
  });
}

export interface FullAnswer {
  status: number | undefined;
  headers: http.IncomingHttpHeaders;
  body: string;
}

export async function readLocal(
  url: string,
  headers: Readonly<Record<string, string>> = {},
  method = 'GET',
): Promise<FullAnswer> {
  return new Promise((resolve, reject) => {
    http
      .request(url, { agent: false, headers, method }, (response) => {
        const chunks: Buffer[] = [];

        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.once('error', reject);
        response.once('end', () => {
          resolve({
            status: response.statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      })
      .once('error', reject)
      .end();
  });
}

export async function portIsFree(port: number): Promise<boolean> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const free = await new Promise<boolean>((resolve) => {
      const probe = net.createServer();

      probe.once('error', () => resolve(false));
      probe.listen({ host: '127.0.0.1', port }, () => probe.close(() => resolve(true)));
    });

    if (free) {
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return false;
}
