import { runGit } from './run-git.js';

type Setting = readonly [key: string, value: string];

export interface SignInSettings {
  address: string;
  settings: readonly Setting[];
  sshCommand: string;
}

export interface SshSources {
  env: NodeJS.ProcessEnv;
  configured?: string | undefined;
  variant?: string | undefined;
}

export const DOWNLOAD_REMOTE = 'origin';

const PASSED_ON = /^(?:credential|http|protocol)\.|^core\.gitproxy$|^ssh\.variant$/;
const PUTTY = /^(?:putty|(?:tortoise)?plink)$/;
const NO_OPTIONS = 'simple';

function programOf(command: string): string {
  const [, inDouble, inSingle, bare] = /^\s*(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(command) ?? [];
  const path = inDouble ?? inSingle ?? bare ?? '';
  const name = path.split(/[\\/]/).at(-1) ?? '';

  return name.toLowerCase().replace(/\.exe$/, '');
}

function chosenSshCommand({ env, configured }: SshSources): string {
  const program = env.GIT_SSH;

  return (
    [
      env.GIT_SSH_COMMAND,
      configured,
      program ? `'${program.replaceAll("'", String.raw`'\''`)}'` : undefined,
      'ssh',
    ].find((command) => command !== undefined && command !== '') ?? 'ssh'
  );
}

export function sshThatNeverAsks(sources: SshSources): string {
  const command = chosenSshCommand(sources);
  const variant = (sources.env.GIT_SSH_VARIANT ?? sources.variant ?? '').toLowerCase();

  if (variant === NO_OPTIONS) {
    return command;
  }

  const isPutty = PUTTY.test(['', 'auto'].includes(variant) ? programOf(command) : variant);

  return `${command} ${isPutty ? '-batch' : '-o BatchMode=yes'}`;
}

async function allSettings(repoRoot: string, signal?: AbortSignal): Promise<Setting[]> {
  const listing = await runGit(['config', '--list', '-z'], { cwd: repoRoot, signal });

  return listing
    .split('\0')
    .filter((entry) => entry !== '')
    .map((entry) => {
      const end = entry.indexOf('\n');

      return end === -1 ? [entry, 'true'] : [entry.slice(0, end), entry.slice(end + 1)];
    });
}

export async function readSignInSettings(
  repoRoot: string,
  remote: string,
  signal?: AbortSignal,
): Promise<SignInSettings> {
  const all = await allSettings(repoRoot, signal);
  const lastOf = (wanted: string): string | undefined =>
    all.filter(([key]) => key === wanted).at(-1)?.[1];
  const address = await runGit(['ls-remote', '--get-url', '--', remote], { cwd: repoRoot, signal });
  const ofRemote = ['proxy', 'proxyauthmethod'].flatMap((name): Setting[] => {
    const value = lastOf(`remote.${remote}.${name}`);

    return value === undefined ? [] : [[`remote.${DOWNLOAD_REMOTE}.${name}`, value]];
  });

  return {
    address: address.replace(/\r?\n$/, ''),
    settings: [...all.filter(([key]) => PASSED_ON.test(key)), ...ofRemote],
    sshCommand: sshThatNeverAsks({
      env: process.env,
      configured: lastOf('core.sshcommand'),
      variant: lastOf('ssh.variant'),
    }),
  };
}

export function environmentToAsk({ sshCommand }: SignInSettings): Record<string, string> {
  return { GIT_SSH_COMMAND: sshCommand };
}

export function environmentToDownload(
  { address, settings, sshCommand }: SignInSettings,
  emptyConfigFile: string,
): Record<string, string> {
  const passedOn: Setting[] = [...settings, [`remote.${DOWNLOAD_REMOTE}.url`, address]];

  return {
    GIT_SSH_COMMAND: sshCommand,
    GIT_CONFIG_GLOBAL: emptyConfigFile,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_COUNT: String(passedOn.length),
    ...Object.fromEntries(
      passedOn.flatMap(([key, value], index) => [
        [`GIT_CONFIG_KEY_${String(index)}`, key],
        [`GIT_CONFIG_VALUE_${String(index)}`, value],
      ]),
    ),
  };
}
