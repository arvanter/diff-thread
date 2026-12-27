import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BoxCount } from '../../src/ui/box-count.js';

afterEach(cleanup);

describe('the count on a box', () => {
  it('describes what points to it', () => {
    render(
      <>
        <button type="button" aria-describedby="count">
          Story 1
        </button>
        <BoxCount id="count">2 of 5 reviewed</BoxCount>
      </>,
    );

    expect(screen.getByRole('button', { description: '2 of 5 reviewed' }).textContent).toBe(
      'Story 1',
    );
    expect(screen.getByRole('paragraph').textContent).toBe('2 of 5 reviewed');
  });
});
