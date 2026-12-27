/** Each of the two is absent while the map doesn't ask for it. */
export function isDimmed(hasFact: boolean | undefined, isOnPath: boolean | undefined): boolean {
  return hasFact === false || isOnPath === false;
}
