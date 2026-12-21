import { cp, rm } from 'node:fs/promises';
import path from 'node:path';

const builtPage = path.resolve(import.meta.dirname, '../../web/dist');
const servedPage = path.resolve(import.meta.dirname, '../dist/page');

await rm(servedPage, { recursive: true, force: true, maxRetries: 5 });
await cp(builtPage, servedPage, { recursive: true });
