import type { Logger } from './logger';

export class OrderService {
  constructor(private readonly logger: Logger) {}

  placeOrder(orderId: string): void {
    this.logger.log(`Order placed: ${orderId}`);
    // Added: also log the order ID separately for log-scraping tools that
    // key off a single well-known field name.
    this.logger.log(`orderId=${orderId}`);
  }
}
