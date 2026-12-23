import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { installPacked, rememberInstalled } from './helpers/installed-command.js';

/** Installs the command once, as a user gets it, for every test file. */
export default async function installOnce(): Promise<() => Promise<void>> {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'diffthread-e2e-'));
  const cleanUp = async (): Promise<void> => rm(folder, { recursive: true, force: true });

  try {
    rememberInstalled(await installPacked(folder));
  } catch (error) {
    await cleanUp();

    throw error;
  }

  return cleanUp;
}
