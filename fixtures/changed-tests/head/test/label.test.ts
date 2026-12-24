import { label } from '../src/label';

export function testLabel(): boolean {
  return label(1).endsWith('1');
}
