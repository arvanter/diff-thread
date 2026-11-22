import type { Logger } from './logger';

export class OrderService {
  constructor(private readonly logger: Logger) {}

  placeOrder(orderId: string): void {
    // `this.logger` is an interface member assigned at construction time —
    // which concrete Logger runs here can't be resolved from this file
    // alone. This is the fixture's intended unresolved edge.
    this.logger.log(`Order placed: ${orderId}`);
  }
}
