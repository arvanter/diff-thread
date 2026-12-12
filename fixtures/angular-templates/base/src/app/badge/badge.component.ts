import { Component } from '@angular/core';

@Component({ selector: 'app-badge', template: '<span>{{ label }}</span>' })
export class Badge {
  label = '';

  toggle(): void {}
}
