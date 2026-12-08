import { useCallback, ClipboardEventHandler } from 'react';
import { getDataTransferFiles } from '../utils/dom';
import { isLongPaste, longPasteFile } from '../utils/longTextPaste';

/** Hands pasted files, and pasted text too long to insert as a text file, to `onPaste`. */
export const useFilePasteHandler = (onPaste: (file: File[]) => void): ClipboardEventHandler =>
  useCallback(
    (evt) => {
      const files = getDataTransferFiles(evt.clipboardData) ?? [];
      const text = evt.clipboardData.getData('text/plain');
      if (isLongPaste(text)) {
        // keeps the editor from inserting the text as well
        evt.preventDefault();
        files.push(longPasteFile(text));
      }
      if (files.length > 0) onPaste(files);
    },
    [onPaste]
  );
