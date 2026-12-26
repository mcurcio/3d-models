// @jscad/stl-serializer ships no type declarations; this covers the one call build.ts makes.
declare module '@jscad/stl-serializer' {
  export function serialize(options: { binary?: boolean | string }, ...objects: unknown[]): ArrayBuffer[];
}
