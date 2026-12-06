export declare function wrap<T, R>(
  callback: (event: T) => Promise<R>,
): (event: T) => Promise<R>;
