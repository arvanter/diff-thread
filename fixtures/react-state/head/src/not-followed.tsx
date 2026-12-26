import { useCallback, useReducer, useRef, useState } from 'react';
import { useState as useOther } from 'other-state';
import { useStored } from './own-hooks';

export function task(): void {
  document.title = 'done';
}

const tasks = new Map([['save', task]]);

export function HeldByState() {
  const [run] = useState(() => task);

  return <button onClick={() => run()} />;
}

export function FromOwnHook() {
  const [, setName] = useStored('name');

  return <button onClick={() => setName('Ada')} />;
}

export function FromReducer() {
  const [, dispatch] = useReducer((count: number, step: number) => count + step, 0);

  return <button onClick={() => dispatch(1)} />;
}

export function FromCallback() {
  const save = useCallback(() => task(), []);

  return <button onClick={() => save()} />;
}

export function FromRef() {
  const latest = useRef(task);
  const run = latest.current;

  return <button onClick={() => run()} />;
}

export function FromMap() {
  const run = tasks.get('save');

  return <button onClick={() => run?.()} />;
}

export function Reassigned() {
  let [, setCount] = useState(0);

  return <button onClick={() => setCount(1)} />;
}

export function FromOtherPackage() {
  const [, setCount] = useOther(0);

  return <button onClick={() => setCount(1)} />;
}

export function Both({ onDone }: { onDone: () => void }) {
  const [, setCount] = useState(0);

  return (
    <button
      onClick={() => {
        setCount(1);
        onDone();
      }}
    />
  );
}
