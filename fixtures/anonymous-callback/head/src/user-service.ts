import { map, type Observable } from './rx';
import { createStore } from './store';

export class UserService {
  private readonly store = createStore();

  users$ = this.store.users$.pipe(map((users) => users.map((user) => user.name.trim())));

  activeCount(): Observable<number> {
    return this.store.users$.pipe(
      map((users) => users.filter((user) => user.active && !user.banned).length),
    );
  }
}
