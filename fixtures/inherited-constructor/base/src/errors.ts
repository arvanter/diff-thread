export class AppError extends Error {
  constructor(message: string) {
    super(message);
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
