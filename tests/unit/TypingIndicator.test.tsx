// @vitest-environment jsdom
import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TypingIndicator } from '../../src/app/components/typing-indicator';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// style modules are built by a bundler plugin; the dot's class names whether it is animated
vi.mock('../../src/app/components/typing-indicator/TypingIndicator.css', () => ({
  TypingDot: ({ animated }: { animated: boolean }) => (animated ? 'animated' : 'still'),
}));

const setWindowFocus = (focused: boolean) => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(focused);
  act(() => {
    window.dispatchEvent(new FocusEvent(focused ? 'focus' : 'blur'));
  });
};

const render = (element: React.ReactElement) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(element);
  });
  return tree;
};

const dots = (tree: ReturnType<typeof create>): string[] =>
  tree.root
    .findAll((n) => n.type === 'span' && n.children.length === 0)
    .map((n) => n.props.className);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TypingIndicator', () => {
  it('animates while the window has focus', () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    const tree = render(<TypingIndicator />);
    expect(dots(tree)).toEqual(['animated', 'animated', 'animated']);
  });

  it('holds still while the window is unfocused, and animates again on focus', () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    const tree = render(<TypingIndicator />);

    setWindowFocus(false);
    expect(dots(tree)).toEqual(['still', 'still', 'still']);

    setWindowFocus(true);
    expect(dots(tree)).toEqual(['animated', 'animated', 'animated']);
  });

  it('starts still in a window that is unfocused when it appears', () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    expect(dots(render(<TypingIndicator />))).toEqual(['still', 'still', 'still']);
  });

  it('stays still with its animation disabled, focused or not', () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    expect(dots(render(<TypingIndicator disableAnimation />))).toEqual(['still', 'still', 'still']);
  });
});
