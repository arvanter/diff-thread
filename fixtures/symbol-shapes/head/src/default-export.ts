const { base, step } = { base: 10, step: 3 };

function helper(value: number): number {
  return value * step + 1;
}

export default {
  scale: (value: number) => helper(value) - base,
};
