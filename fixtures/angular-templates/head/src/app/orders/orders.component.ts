import { Component } from '@angular/core';
import { BaseList } from '../base-list';

export interface Order {
  id: number;
  total: number;
}

@Component({ selector: 'app-orders', templateUrl: './orders.component.html' })
export class OrdersComponent extends BaseList {
  orders: Order[] = [];
  open = false;

  save(): void {}

  select(id: number): void {
    this.open = id > 0;
  }
}
