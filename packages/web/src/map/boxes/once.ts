export function once<Thing>(make: () => Thing): () => Thing {
  let made: { thing: Thing } | undefined;

  return () => {
    made ??= { thing: make() };

    return made.thing;
  };
}
