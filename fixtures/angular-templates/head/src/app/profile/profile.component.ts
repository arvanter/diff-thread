import { Component } from '@angular/core';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.component.html',
})
export class Profile {
  name = '';

  save(): void {
    this.name = this.name.trim().toLowerCase();
  }
}
