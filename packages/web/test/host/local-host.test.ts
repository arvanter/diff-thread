import { afterEach, describe, expect, it, vi } from 'vitest';
import { localHost } from '../../src/host/local-host.js';
import { FileState, NoAnswerError, OpenAnswer, RefusedError } from '../../src/host/review-host.js';
import { packageOf } from '../helpers/review-package.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function answerWith(answer: () => Promise<Response>) {
  const fetch = vi.fn(answer);

  vi.stubGlobal('fetch', fetch);

  return fetch;
}

function cutOff(): Response {
  const body = new ReadableStream({
    start: (controller) => {
      controller.error(new TypeError('network error'));
    },
  });

  return new Response(body);
}

const NO_ANSWERS = [
  {
    situation: 'the command is gone',
    answer: async () => Promise.reject(new TypeError('Failed to fetch')),
  },
  {
    situation: 'the key is of an earlier run',
    answer: async () => Promise.resolve(new Response('', { status: 403 })),
  },
  {
    situation: 'the answer is cut off',
    answer: async () => Promise.resolve(cutOff()),
  },
];

describe('localHost', () => {
  it('gets the review package from next to the page', async () => {
    const reviewPackage = packageOf();
    const fetch = answerWith(async () => Promise.resolve(Response.json(reviewPackage)));

    expect(await localHost.loadPackage()).toEqual(reviewPackage);
    expect(fetch.mock.calls).toEqual([['./review-package.json']]);
  });

  it.each(NO_ANSWERS)('says there is no answer when $situation', async ({ answer }) => {
    answerWith(answer);

    await expect(localHost.loadPackage()).rejects.toBeInstanceOf(NoAnswerError);
  });

  it('does not call an answer that is not JSON no answer', async () => {
    answerWith(async () => Promise.resolve(new Response('<p>hello</p>')));

    await expect(localHost.loadPackage()).rejects.toBeInstanceOf(SyntaxError);
  });
});

describe('localHost: the editor', () => {
  it('asks what stands on disk of all files at once', async () => {
    const states = [FileState.same, null, FileState.differs, FileState.missing, FileState.outside];
    const fetch = answerWith(async () => Promise.resolve(Response.json(states)));

    expect(await localHost.lookAtFiles()).toEqual(states);
    expect(fetch.mock.calls).toEqual([['./editor']]);
  });

  it('tells a refusal from no answer at all', async () => {
    const opened = async (): Promise<unknown> => localHost.openInEditor({ number: 0, line: 1 });

    answerWith(async () => Promise.resolve(new Response('', { status: 403 })));
    await expect(opened()).rejects.toBeInstanceOf(RefusedError);

    answerWith(async () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(opened()).rejects.not.toBeInstanceOf(RefusedError);
  });

  it('asks to open a file by its number and line only, in a request that changes something', async () => {
    for (const answer of Object.values(OpenAnswer)) {
      const fetch = answerWith(async () => Promise.resolve(Response.json(answer)));

      expect(await localHost.openInEditor({ number: 3, line: 12 })).toBe(answer);
      expect(fetch.mock.calls).toEqual([['./editor/3/12', { method: 'POST' }]]);
    }
  });

  it.each(NO_ANSWERS)('says there is no answer when $situation', async ({ answer }) => {
    answerWith(answer);

    await expect(localHost.lookAtFiles()).rejects.toBeInstanceOf(NoAnswerError);
    await expect(localHost.openInEditor({ number: 0, line: 1 })).rejects.toBeInstanceOf(
      NoAnswerError,
    );
  });
});
