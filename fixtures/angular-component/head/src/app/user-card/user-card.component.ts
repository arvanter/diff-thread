import { Component } from '@angular/core';

@Component({
  selector: 'app-user-card',
  templateUrl: './user-card.component.html',
  styleUrls: ['./user-card.component.css', '../shared/table.css'],
})
export class UserCardComponent {
  name = '';

  save(): void {
    this.name = this.name.trim();
  }
}
