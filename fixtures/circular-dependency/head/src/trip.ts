export function planTrip(days: number): string {
  return [byCar(days), byTrain(days)].join(' or ');
}

export function byTrain(days: number): string {
  return bookHotel(days);
}

export function byCar(days: number): string {
  return bookHotel(days);
}

export function bookHotel(days: number): string {
  return days > 1 ? planTrip(days - 1) : 'home';
}
