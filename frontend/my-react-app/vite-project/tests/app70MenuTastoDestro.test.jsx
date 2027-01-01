// tests/app70MenuTastoDestro.test.jsx  [palacan-app70]
// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { usaGestiBolla } from '../src/utils/gestiBolla';

const Bolla = ({ apri }) => {
  const { stile, spostamento, ...gesti } = usaGestiBolla({ onTieniPremuto: apri });  // eslint-disable-line no-unused-vars
  return <div data-testid="b" {...gesti}>ciao</div>;
};

describe('tasto destro su un messaggio', () => {
  it('si riapre anche dopo aver chiuso il menu con Esc (nessun clic in mezzo)', () => {
    const apri = vi.fn();
    render(<Bolla apri={apri} />);
    for (let i = 1; i <= 3; i += 1) {
      fireEvent(screen.getByTestId('b'), Object.assign(new MouseEvent('pointerdown', { bubbles: true, button: 2 })));
      fireEvent.contextMenu(screen.getByTestId('b'));
      expect(apri).toHaveBeenCalledTimes(i);
    }
  });
});
