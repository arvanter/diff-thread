import { useEffect, useState as useReactState } from 'react';

export function useStored(key: string): [string, (next: string) => void] {
  const [value, setValue] = useReactState('');

  useEffect(() => {
    setValue(key);
  }, [key]);

  return [value, setValue];
}

export function useState(initial: number): [number, (next: number) => void] {
  return [initial, () => undefined];
}
