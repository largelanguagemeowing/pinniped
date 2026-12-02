import React, { ReactNode, useEffect } from 'react';
import { ErrorBoundary } from './ErrorBoundary';

function Dismiss({ dismiss }: { dismiss: () => void }) {
  useEffect(() => {
    dismiss();
  }, [dismiss]);
  return null;
}

type DialogBoundaryProps = {
  // must unmount the boundary; that resets it for the next opening
  dismiss: () => void;
  children: ReactNode;
};

// An app-level dialog that cannot render closes; without this it takes the client and its call down.
export function DialogBoundary({ dismiss, children }: DialogBoundaryProps) {
  return <ErrorBoundary fallback={() => <Dismiss dismiss={dismiss} />}>{children}</ErrorBoundary>;
}
