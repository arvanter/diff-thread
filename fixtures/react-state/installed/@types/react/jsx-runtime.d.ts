export namespace JSX {
  interface Element {
    readonly type: string;
  }

  interface IntrinsicElements {
    button: { onClick?: () => void; children?: unknown };
  }
}

export function jsx(type: string, props: unknown): JSX.Element;
export function jsxs(type: string, props: unknown): JSX.Element;
