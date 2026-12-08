// @vitest-environment jsdom
import React from 'react';
import { act, create, ReactTestInstance } from 'react-test-renderer';
import parse from 'html-dom-parser';
import { DOMNode } from 'html-react-parser';
import { describe, expect, it, vi } from 'vitest';
import { CodeBlock } from '../../src/app/plugins/react-custom-html-parser';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// style modules are built by a bundler plugin; each export is named after itself
vi.mock(
  '../../src/app/styles/CustomHtml.css',
  () =>
    new Proxy({}, { has: () => true, get: (_t, key) => (key === 'then' ? undefined : String(key)) })
);

const render = (html: string) => {
  const pre = parse(html)[0] as unknown as { children: DOMNode[] };
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<CodeBlock opts={{}}>{pre.children}</CodeBlock>);
  });
  return tree;
};

const content = (tree: ReturnType<typeof create>): ReactTestInstance =>
  tree.root.find((n) => n.props.id === 'code-block-content');
const wrapped = (tree: ReturnType<typeof create>) =>
  String(content(tree).props.className).includes('CodeBlockWrap');
const wrapButton = (tree: ReturnType<typeof create>) =>
  tree.root.find((n) => n.props['aria-pressed'] !== undefined && n.type === 'button');

describe('CodeBlock wrap toggle', () => {
  it('wraps a block without a language', () => {
    expect(wrapped(render('<pre><code>some log line</code></pre>'))).toBe(true);
  });

  it('keeps a block with a language unwrapped', () => {
    expect(wrapped(render('<pre><code class="language-js">let a = 1;</code></pre>'))).toBe(false);
  });

  it('toggles on click', () => {
    const tree = render('<pre><code class="language-js">let a = 1;</code></pre>');
    act(() => wrapButton(tree).props.onClick());
    expect(wrapped(tree)).toBe(true);
    expect(wrapButton(tree).props['aria-pressed']).toBe(true);
    act(() => wrapButton(tree).props.onClick());
    expect(wrapped(tree)).toBe(false);
  });
});
