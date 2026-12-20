import { checkName, checkPhone } from './checks';

export function register(name: string, contact: string): boolean {
  return checkName(name) && checkPhone(contact);
}
