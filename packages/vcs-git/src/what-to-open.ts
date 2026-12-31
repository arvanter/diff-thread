export const WhatToOpenKind = { name: 'name', pullRequest: 'pull-request' } as const;
export type WhatToOpenKind = (typeof WhatToOpenKind)[keyof typeof WhatToOpenKind];

export interface PullRequestAddress {
  host: string;
  repo: string;
}

export interface PullRequest {
  kind: typeof WhatToOpenKind.pullRequest;
  number: number;
  address?: PullRequestAddress;
}

export interface NamedRef {
  kind: typeof WhatToOpenKind.name;
  name: string;
}

export type WhatToOpen = PullRequest | NamedRef;

const NUMBER = /^#?([1-9]\d*)$/;
const ADDRESS =
  /^https?:\/\/(?:[^/@]*@)?([^/:?#]+)(?::\d+)?\/([^/]+\/[^/]+)\/pull\/([1-9]\d*)(?:[/?#].*)?$/i;

export function whatToOpen(word: string): WhatToOpen {
  const number = NUMBER.exec(word)?.[1];

  if (number !== undefined) {
    return { kind: WhatToOpenKind.pullRequest, number: Number(number) };
  }

  const [, host, repo, inAddress] = ADDRESS.exec(word) ?? [];

  if (host !== undefined && repo !== undefined && inAddress !== undefined) {
    return {
      kind: WhatToOpenKind.pullRequest,
      number: Number(inAddress),
      address: { host, repo },
    };
  }

  return { kind: WhatToOpenKind.name, name: word };
}
