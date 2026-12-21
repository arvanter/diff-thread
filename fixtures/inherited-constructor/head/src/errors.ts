export class AppError extends Error {
  constructor(message: string, status = 500) {
    super(`${status} ${message}`);
  }
}

export class NotFound extends AppError {}

export class MissingUser extends NotFound {}

export class Validation extends AppError {
  constructor(readonly field: string) {
    super(`invalid ${field}`);
  }
}

export class EmailFormat extends Validation {}

export class Conflict extends AppError {}
