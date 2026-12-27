export interface AskedAnimation {
  element: Element;
  steps: Keyframe[];
  options: KeyframeAnimationOptions;
  startTime: CSSNumberish | null;
  wasStopped: boolean;
}

/** jsdom has no animations. Writes down each that is asked for, and gives back the list. */
export function standInForAnimations(): AskedAnimation[] {
  const asked: AskedAnimation[] = [];

  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(
      this: Element,
      steps: Keyframe[],
      options: KeyframeAnimationOptions,
    ): Pick<Animation, 'startTime' | 'cancel'> {
      const animation = {
        element: this,
        steps,
        options,
        startTime: null,
        wasStopped: false,
        cancel: () => {
          animation.wasStopped = true;
        },
      };

      asked.push(animation);

      return animation;
    },
  });

  return asked;
}
