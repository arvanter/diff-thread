import { fake } from 'fake-lib';
import { format } from 'dual-lib';
import { shared } from '@acme/shared';
import { missing } from '@app/missing';
import { virtual } from 'virtual-mod';
import template from './template.html';
import { helper } from 'src/util/helper';

export function main(): string {
  return [fake, format, shared, missing, virtual, template, helper()].join(' ');
}
