export class Thermometer {
  private celsius = 0;
  readonly label = 'thermo';

  constructor(private readonly offset: number, private readonly unit = 'C') {}

  get fahrenheit(): number {
    return this.celsius * 1.8 + 32;
  }

  set fahrenheit(value: number) {
    this.celsius = (value - 32) / 1.8 + this.offset;
  }
}
