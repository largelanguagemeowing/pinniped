import React, { ReactNode, useEffect, useRef } from 'react';
import { Header, Menu, Scroll, config } from 'folds';

import * as css from './AutocompleteMenu.css';

type AutocompleteMenuProps = {
  requestClose: () => void;
  headerContent: ReactNode;
  children: ReactNode;
};
export function AutocompleteMenu({ headerContent, requestClose, children }: AutocompleteMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // a press anywhere outside the menu closes it
  useEffect(() => {
    const handlePointerDown = (evt: PointerEvent) => {
      if (evt.target instanceof Node && containerRef.current?.contains(evt.target)) return;
      requestClose();
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [requestClose]);

  return (
    <div className={css.AutocompleteMenuBase}>
      <div className={css.AutocompleteMenuContainer} ref={containerRef}>
        <Menu className={css.AutocompleteMenu}>
          <Header className={css.AutocompleteMenuHeader} size="400">
            {headerContent}
          </Header>
          <Scroll style={{ flexGrow: 1 }}>
            <div style={{ padding: config.space.S200 }}>{children}</div>
          </Scroll>
        </Menu>
      </div>
    </div>
  );
}
