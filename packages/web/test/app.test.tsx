import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/app.js';

afterEach(() => {
  cleanup();
});

describe('page', () => {
  it('shows the DiffThread name as its heading and an empty main area', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('DiffThread');
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.getByRole('main').childNodes).toHaveLength(0);
  });
});
