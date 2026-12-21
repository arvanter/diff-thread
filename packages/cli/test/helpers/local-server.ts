import http from 'node:http';
import net from 'node:net';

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
