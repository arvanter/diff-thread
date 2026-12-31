export interface GivenOption {
  flag: string;
  value?: string;
}

export interface GivenCommand {
  command: string;
  what: string | undefined;
  options: readonly GivenOption[];
}

const AS_IT_IS = /^[A-Za-z0-9._/+=:-]+$/;
const IN_QUOTES = /^[A-Za-z0-9._/+=:, #@~()[\]{}-]+$/;
const PULL_REQUEST_ADDRESS =
  /^(https?:\/\/)(?:[^/@]*@)?([^/]+\/[^/]+\/[^/]+\/pull\/\d+)(?:[/?#].*)?$/i;

export function safeToPaste(text: string): string | undefined {
  if (text.startsWith('-') || !IN_QUOTES.test(text)) {
    return undefined;
  }

  return AS_IT_IS.test(text) ? text : `"${text}"`;
}

export function commandWithProject(given: GivenCommand, project: string): string | undefined {
  const what = given.what?.replace(PULL_REQUEST_ADDRESS, '$1$2');
  const options = [...given.options, { flag: '--project', value: project }];
  const parts = [
    ...(what === undefined ? [] : [safeToPaste(what)]),
    ...options.flatMap(({ flag, value }) =>
      value === undefined ? [flag] : [flag, safeToPaste(value)],
    ),
  ];

  return parts.includes(undefined)
    ? undefined
    : ['npx diffthread', given.command, ...parts].join(' ');
}
