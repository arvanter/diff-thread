import { useState } from 'react';

export function Toggle() {
  const [open] = useState(false);

  return <button>{open ? 'Hide' : 'Show'}</button>;
}
