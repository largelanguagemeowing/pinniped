import React, { ClipboardEvent, ClipboardEventHandler } from 'react';
import { act, create } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { useFilePasteHandler } from '../../src/app/hooks/useFilePasteHandler';
import { LONG_PASTE_CHARACTERS } from '../../src/app/utils/longTextPaste';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const renderHandler = (onPaste: (files: File[]) => void): ClipboardEventHandler => {
  let handler: ClipboardEventHandler | undefined;
  function Probe() {
    handler = useFilePasteHandler(onPaste);
    return null;
  }
  act(() => {
    create(<Probe />);
  });
  if (!handler) throw new Error('hook did not render');
  return handler;
};

type Clipboard = { files: File[]; text: string };
const paste = (handler: ClipboardEventHandler, { files, text }: Clipboard) => {
  let defaultPrevented = false;
  const evt = {
    clipboardData: {
      files: Object.assign([...files], { item: (i: number) => files[i] ?? null }),
      getData: (format: string) => (format === 'text/plain' ? text : ''),
    },
    preventDefault: () => {
      defaultPrevented = true;
    },
  } as unknown as ClipboardEvent;
  handler(evt);
  return { defaultPrevented };
};

const longText = 'a'.repeat(LONG_PASTE_CHARACTERS + 1);
const image = new File(['png'], 'shot.png', { type: 'image/png' });

describe('useFilePasteHandler', () => {
  it('lets the editor insert short text', () => {
    const onPaste = vi.fn();
    const { defaultPrevented } = paste(renderHandler(onPaste), { files: [], text: 'hello' });
    expect(onPaste).not.toHaveBeenCalled();
    expect(defaultPrevented).toBe(false);
  });

  it('attaches long text as message.txt instead of inserting it', async () => {
    const onPaste = vi.fn();
    const { defaultPrevented } = paste(renderHandler(onPaste), { files: [], text: longText });
    expect(defaultPrevented).toBe(true);
    expect(onPaste).toHaveBeenCalledTimes(1);
    const [[file]] = onPaste.mock.calls[0] as [File[]];
    expect(file.name).toBe('message.txt');
    expect(await file.text()).toBe(longText);
  });

  it('attaches pasted files and leaves their short text to the editor', () => {
    const onPaste = vi.fn();
    const { defaultPrevented } = paste(renderHandler(onPaste), {
      files: [image],
      text: 'shot.png',
    });
    expect(onPaste).toHaveBeenCalledWith([image]);
    expect(defaultPrevented).toBe(false);
  });

  it('attaches pasted files and long text together', () => {
    const onPaste = vi.fn();
    const { defaultPrevented } = paste(renderHandler(onPaste), { files: [image], text: longText });
    expect(defaultPrevented).toBe(true);
    expect(onPaste).toHaveBeenCalledTimes(1);
    expect((onPaste.mock.calls[0][0] as File[]).map((f) => f.name)).toEqual([
      'shot.png',
      'message.txt',
    ]);
  });
});
