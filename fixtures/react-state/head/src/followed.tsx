import React, { useEffect, useState, useState as useLocal } from 'react';
import * as ReactAll from 'react';

export function addOne(count: number): number {
  return count + 1;
}

export function Toggle() {
  const [open, setOpen] = useState(false);

  return <button onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>;
}

export function OtherName() {
  const [count, setCount] = useLocal(0);

  return <button onClick={() => setCount(count + 1)} />;
}

export function FromDefault() {
  const [count, setCount] = React.useState(0);

  return <button onClick={() => setCount(count + 1)} />;
}

export function FromNamespace() {
  const [count, setCount] = ReactAll.useState(0);

  return <button onClick={() => setCount(count + 1)} />;
}

export function SetterOnly() {
  const [, setCount] = useState(0);

  return <button onClick={() => setCount(1)} />;
}

export function InEffect() {
  const [text, setText] = useState('');
  const clear = () => setText('');

  useEffect(() => {
    setText('ready');
  }, []);

  return <button onClick={clear}>{text}</button>;
}

export function OddName() {
  const [open, flip] = useState(false);

  return <button onClick={() => flip(!open)} />;
}

export function Counter() {
  const [count, setCount] = useState(0);

  return <button onClick={() => setCount(addOne)}>{count}</button>;
}
