import { useCallback, useEffect } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import {
  callDocumentFullscreenAtom,
  callFullscreenAtom,
  callWindowedFullscreenAtom,
} from '../../state/call';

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
  const active = useAtomValue(callFullscreenAtom);
  const [documentFullscreen, setDocumentFullscreen] = useAtom(callDocumentFullscreenAtom);
  const [windowed, setWindowed] = useAtom(callWindowedFullscreenAtom);

  useEffect(() => {
    setDocumentFullscreen(isOurs());
    const onChange = () => setDocumentFullscreen(isOurs());
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      setDocumentFullscreen(false);
      setWindowed(false);
      if (isOurs()) document.exitFullscreen();
    };
  }, [setDocumentFullscreen, setWindowed]);

  const toggle = useCallback(() => {
    if (documentFullscreen) document.exitFullscreen();
    else if (!windowed) document.documentElement.requestFullscreen();
    setWindowed(false);
  }, [documentFullscreen, windowed, setWindowed]);

  const toggleWindowed = useCallback(() => setWindowed((on) => !on), [setWindowed]);

  return { active, windowed, toggle, toggleWindowed };
}
