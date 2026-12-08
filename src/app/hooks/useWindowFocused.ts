import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener('focus', onChange);
  window.addEventListener('blur', onChange);
  return () => {
    window.removeEventListener('focus', onChange);
    window.removeEventListener('blur', onChange);
  };
};

/**
 * Whether this window has the system's focus. Focus moving into one of the page's frames keeps it
 * focused; leaving the system from inside such a frame fires nothing here, so that goes unnoticed.
 */
export const useWindowFocused = (): boolean =>
  useSyncExternalStore(subscribe, () => document.hasFocus());
