import type { ReviewPackage } from '@diffthread/core/types';
import { NoAnswerError, type ReviewHost } from './review-host.js';

const PACKAGE_ADDRESS = './review-package.json';

async function textAt(address: string): Promise<string> {
  try {
    const response = await fetch(address);

    if (response.ok) {
      return await response.text();
    }
  } catch (error) {
    throw new NoAnswerError(`${address} could not be loaded`, { cause: error });
  }

  throw new NoAnswerError(`${address} was refused`);
}

export const localHost: ReviewHost = {
  loadPackage: async () => JSON.parse(await textAt(PACKAGE_ADDRESS)) as ReviewPackage,
};
