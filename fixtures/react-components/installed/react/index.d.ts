import type { JSX } from './jsx-runtime';

export type ReactNode = JSX.Element | string | number | boolean | null | undefined | Iterable<ReactNode>;
