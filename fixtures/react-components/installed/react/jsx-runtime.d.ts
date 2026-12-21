export namespace JSX {
  export interface Element {
    readonly type: unknown;
  }

  export interface ElementChildrenAttribute {
    children: {};
  }

  export interface IntrinsicElements {
    [name: string]: Record<string, unknown>;
  }
}

export declare function jsx(type: unknown, props: unknown, key?: string): JSX.Element;
export declare function jsxs(type: unknown, props: unknown, key?: string): JSX.Element;
export declare const Fragment: unique symbol;
