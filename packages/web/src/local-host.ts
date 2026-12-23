import type { ReviewPackage } from '@diffthread/core/types';
import {
  NoAnswerError,
  RefusedError,
  type FileState,
  type OpenAnswer,
  type ReviewHost,
} from './review-host.js';

const PACKAGE_ADDRESS = './review-package.json';
const EDITOR_ADDRESS = './editor';

async function textAt(address: string, ...how: RequestInit[]): Promise<string> {
  try {
    const response = await fetch(address, ...how);

    if (response.ok) {
      return await response.text();
    }
  } catch (error) {
    throw new NoAnswerError(`${address} could not be loaded`, { cause: error });
  }

  throw new RefusedError(`${address} was refused`);
}

export const localHost: ReviewHost = {
  loadPackage: async () => JSON.parse(await textAt(PACKAGE_ADDRESS)) as ReviewPackage,
  lookAtFiles: async () => JSON.parse(await textAt(EDITOR_ADDRESS)) as (FileState | null)[],
  openInEditor: async ({ number, line }) => {
    const address = `${EDITOR_ADDRESS}/${String(number)}/${String(line)}`;

    return JSON.parse(await textAt(address, { method: 'POST' })) as OpenAnswer;
  },
};
