import React from 'react';
import { Scroll, as } from 'folds';
import classNames from 'classnames';

import * as css from './UploadBoard.css';

/** The files picked for the next message, side by side above the composer's text. */
export const UploadBoard = as<'div'>(({ className, children, ...props }, ref) => (
  <div className={classNames(css.UploadBoard, className)} {...props} ref={ref}>
    <Scroll direction="Horizontal" size="300" hideTrack visibility="Hover">
      <div className={css.UploadBoardRow}>{children}</div>
    </Scroll>
  </div>
));
