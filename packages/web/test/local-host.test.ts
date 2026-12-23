import { afterEach, describe, expect, it, vi } from 'vitest';
import { localHost } from '../src/local-host.js';
import { NoAnswerError } from '../src/review-host.js';
import { packageOf } from './helpers/review-package.js';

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
