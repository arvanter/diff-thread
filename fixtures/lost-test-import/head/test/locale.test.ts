export async function testLocale(name: string): Promise<boolean> {
  return (await import(`../src/locale/${name}`)) !== undefined;
}
