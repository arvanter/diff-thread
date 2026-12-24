import { getPrice } from './price';
import { countStock } from './stock';

export function basketRoute(id: string): string {
  return `v2:${getPrice(id)}`;
}

export function exportRoute(id: string): string {
  return `v2:${getPrice(id)}`;
}

export function invoiceRoute(id: string): string {
  return `v2:${getPrice(id)}`;
}

export function productRoute(id: string): string {
  return `v2:${getPrice(id)}`;
}

export function searchRoute(id: string): string {
  return `v2:${getPrice(id)}`;
}

export function stockRoute(id: string): string {
  return `v2:${countStock(id)}`;
}
