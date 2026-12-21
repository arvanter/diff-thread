import { EmailFormat, MissingUser, NotFound } from './errors';

export function findUser(id: string): never {
  throw new NotFound(`user ${id}`);
}

export function loadProfile(id: string): never {
  throw new MissingUser(`profile ${id}`);
}

export function checkEmail(email: string): never {
  throw new EmailFormat(email);
}
