import { useState } from './own-hooks';

export function FromOwnState() {
  const [, setCount] = useState(0);

  return <button onClick={() => setCount(1)} />;
}
