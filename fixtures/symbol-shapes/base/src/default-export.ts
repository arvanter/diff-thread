const { base, step } = { base: 10, step: 2 };

function helper(value: number): number {
  return value * step;
}

export default {
  scale: (value: number) => helper(value) + base,
};
