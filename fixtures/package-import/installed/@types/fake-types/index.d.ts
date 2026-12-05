declare module 'virtual-mod' {
  export const virtual: string;
}

declare module '*.html' {
  const content: string;
  export default content;
}
