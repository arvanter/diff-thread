const handlers: string[] = [];

function use(handler: string): void {
  handlers.push(handler);
}

/*
use('auth');
*/
use('log');
