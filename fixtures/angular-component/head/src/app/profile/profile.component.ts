import { Component as NgComponent } from '@angular/core';

@NgComponent({
  selector: 'app-profile',
  templateUrl: './profile-view.component.html',
  styleUrl: './profile.component.css',
})
export class ProfileComponent {
  email = '';
  phone = '';
}
