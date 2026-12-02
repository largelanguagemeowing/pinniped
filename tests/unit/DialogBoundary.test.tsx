import React, { useState } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogBoundary } from '../../src/app/components/DialogBoundary';

function Content({ broken }: { broken: boolean }) {
  if (broken) throw new Error('bad dialog');
  return <b>dialog content</b>;
}

describe('DialogBoundary', () => {
  beforeEach(() => {
    // React and the boundary both log the contained error
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('closes a dialog that cannot render, keeps the rest, and lets it open again', () => {
    let open!: (broken: boolean) => void;
    let state: { broken: boolean } | undefined;
    function Host() {
      const [opened, setOpened] = useState<{ broken: boolean }>();
      state = opened;
      open = (broken) => setOpened({ broken });
      return (
        <>
          <i>call</i>
          {opened && (
            <DialogBoundary dismiss={() => setOpened(undefined)}>
              <Content broken={opened.broken} />
            </DialogBoundary>
          )}
        </>
      );
    }
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(<Host />);
    });

    act(() => open(true));
    expect(state).toBeUndefined();
    expect(JSON.stringify(renderer.toJSON())).toContain('call');

    act(() => open(false));
    expect(JSON.stringify(renderer.toJSON())).toContain('dialog content');
  });
});
