import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface GitServer {
  origin: string;
  requests: IncomingMessage[];
  /** Resolves when this many of its connections were closed by the other side. */
  closed: (count: number) => Promise<void>;
  stop: () => Promise<void>;
}

/** An HTTP server on this computer that git talks to; `answer` decides what it says. */
export async function startGitServer(
  answer: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<GitServer> {
  const requests: IncomingMessage[] = [];
  const closures: (() => void)[] = [];
  let closedCount = 0;
  const server = createServer((request, response) => {
    requests.push(request);
    request.socket.once('close', () => {
      closedCount += 1;
      closures.forEach((check) => check());
    });
    answer(request, response);
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    origin: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    requests,
    closed: async (count) =>
      new Promise((resolve) => {
        const check = (): void => {
          if (closedCount >= count) {
            resolve();
          }
        };

        closures.push(check);
        check();
      }),
    stop: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/** What `git ls-remote` gets from a server that speaks the old protocol, for a repository with one ref. */
export function refsAnswer(ref: string, commit: string): string {
  const line = (text: string): string =>
    `${(Buffer.byteLength(text) + 4).toString(16).padStart(4, '0')}${text}`;

  return `${line('# service=git-upload-pack\n')}0000${line(`${commit} ${ref}\0agent=test\n`)}0000`;
}
