import { Component } from '@angular/core';

@Component({ selector: 'app-badge', template: `<span (click)="toggle()">{{ label | uppercase }}</span>` })
export class Badge {
  label = '';

  toggle(): void {}
}
