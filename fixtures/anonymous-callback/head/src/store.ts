import type { Observable } from './rx';

export interface User {
  name: string;
  active: boolean;
  banned: boolean;
}

export declare function createStore(): { users$: Observable<User[]> };
