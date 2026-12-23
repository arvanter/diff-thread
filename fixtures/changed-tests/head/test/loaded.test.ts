declare const require: (path: string) => { required: () => string };

export async function testLater(): Promise<boolean> {
  const { loadedLater } = await import('../src/later');

  return loadedLater() === 'much later';
}

export function testRequired(): boolean {
  return require('../src/required').required() === 'still required';
}
