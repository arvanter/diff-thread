import * as ng from '@angular/core';

@ng.Component({
  selector: 'app-orders',
  templateUrl: './orders.component.html',
  styleUrls: ['../shared/table.css'],
})
export class OrdersComponent {
  orders: string[] = [];
}
