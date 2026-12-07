import { useCallback, useEffect, useState } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import { callFullscreenAtom, callWindowedFullscreenAtom } from '../../state/call';

const isOurs = (): boolean => document.fullscreenElement === document.documentElement;

export type CallFullscreen = {
  /** The app layout leaves only the call view on screen, in either mode. */
  active: boolean;
  /** The call view fills the app window while the window itself is not fullscreen. */
  windowed: boolean;
  /** Leaves fullscreen when active in either mode, enters the window's fullscreen otherwise. */
  toggle: () => void;
  /** Switches the windowed mode; it stays on after the window's fullscreen ends. */
  toggleWindowed: () => void;
};

/**
 * Fullscreens the call view in one of two modes: the whole document goes fullscreen, or (windowed)
 * only the app layout does, so the call view fills the app window. In both, the layout leaves only
 * the call view on screen (`callFullscreenAtom`). Not the call element itself: popouts, tooltips
 * and modals are portaled to the body and would not show. Unmounting (the call ended or its view
 * closed) leaves both modes.
 */
export function useCallFullscreen(): CallFullscreen {
  const setLayoutFullscreen = useSetAtom(callFullscreenAtom);
  const [windowed, setWindowed] = useAtom(callWindowedFullscreenAtom);
  const [documentFullscreen, setDocumentFullscreen] = useState(isOurs);

  useEffect(() => {
    const onChange = () => setDocumentFullscreen(isOurs());
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      setLayoutFullscreen(false);
      setWindowed(false);
      if (isOurs()) document.exitFullscreen();
    };
  }, [setLayoutFullscreen, setWindowed]);

  const active = documentFullscreen || windowed;
  useEffect(() => setLayoutFullscreen(active), [active, setLayoutFullscreen]);

  const toggle = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (!windowed) document.documentElement.requestFullscreen();
    setWindowed(false);
  }, [windowed, setWindowed]);

  const toggleWindowed = useCallback(() => setWindowed((on) => !on), [setWindowed]);

  return { active, windowed, toggle, toggleWindowed };
}
