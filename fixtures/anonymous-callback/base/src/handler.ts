import { wrap } from './wrap';

export const handler = wrap(async (event: { body: string }) => {
  const parsed = JSON.parse(event.body) as { id: string };

  return { status: 200, id: parsed.id };
});
