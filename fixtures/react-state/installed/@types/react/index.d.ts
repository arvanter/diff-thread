export = React;
export as namespace React;

declare namespace React {
  type SetStateAction<S> = S | ((previous: S) => S);
  type Dispatch<A> = (value: A) => void;

  interface RefObject<T> {
    current: T;
  }

  function useState<S>(initialState: S | (() => S)): [S, Dispatch<SetStateAction<S>>];
  function useState<S = undefined>(): [S | undefined, Dispatch<SetStateAction<S | undefined>>];
  function useReducer<S, A>(reducer: (state: S, action: A) => S, initialState: S): [S, Dispatch<A>];
  function useCallback<T>(callback: T, dependencies: readonly unknown[]): T;
  function useRef<T>(initialValue: T): RefObject<T>;
  function useEffect(effect: () => void, dependencies?: readonly unknown[]): void;
}
