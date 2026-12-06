export interface Observable<T> {
  pipe<R>(operator: (source: Observable<T>) => Observable<R>): Observable<R>;
}

export declare function map<T, R>(
  project: (value: T) => R,
): (source: Observable<T>) => Observable<R>;
