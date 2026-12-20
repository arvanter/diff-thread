import { checkEmail, checkName } from './checks';

export function register(name: string, contact: string): boolean {
  return checkName(name) && checkEmail(contact);
}
