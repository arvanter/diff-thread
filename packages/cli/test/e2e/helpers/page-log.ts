import type { Page } from '@playwright/test';

export interface PageLog {
  /** What the page writes to the console, and its errors. */
  messages: string[];
  /** The address of each request, the refused ones too. */
  requests: string[];
}

export function logOf(page: Page): PageLog {
  const log: PageLog = { messages: [], requests: [] };

  page.on('request', (request) => log.requests.push(request.url()));
  page.on('console', (message) => log.messages.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', (error) => log.messages.push(`page error: ${error.message}`));

  return log;
}

/** Refuses each request that is not for the page's own address. */
export async function refuseOthers(page: Page, address: string): Promise<void> {
  await page.route('**/*', async (route) =>
    route.request().url().startsWith(address) ? route.continue() : route.abort(),
  );
}
