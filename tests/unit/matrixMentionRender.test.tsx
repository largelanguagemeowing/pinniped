// @vitest-environment jsdom
import React from 'react';
import { act, create } from 'react-test-renderer';
import { MatrixClient } from 'matrix-js-sdk';
import { describe, expect, it, vi } from 'vitest';
import { renderMatrixMention } from '../../src/app/plugins/react-custom-html-parser';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// style modules are built by a bundler plugin; a recipe returns its own name
vi.mock(
  '../../src/app/styles/CustomHtml.css',
  () =>
    new Proxy(
      {},
      { has: () => true, get: (_t, key) => (key === 'then' ? undefined : () => String(key)) }
    )
);

const mx = { getRoom: () => null, getUserId: () => '@me:x.org' } as unknown as MatrixClient;

const mention = (href: string) => {
  const element = renderMatrixMention(mx, undefined, href, {});
  if (!element) return undefined;
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(element);
  });
  return tree.root.findByType('a').props;
};

describe('renderMatrixMention', () => {
  it('renders a matrix: user link like its matrix.to form', () => {
    const uri = mention('matrix:u/alice:x.org');
    const to = mention('https://matrix.to/#/@alice:x.org');
    expect(uri['data-mention-id']).toBe('@alice:x.org');
    expect(uri.children).toBe(to.children);
  });

  it('carries the room, event and via servers', () => {
    const props = mention('matrix:roomid/abc:x.org/e/ev1?via=a.org&via=b.org');
    expect(props['data-mention-id']).toBe('!abc:x.org');
    expect(props['data-mention-event-id']).toBe('$ev1');
    expect(props['data-mention-via']).toBe('a.org,b.org');
  });

  it('leaves an unparseable matrix: link to render as a plain link', () => {
    expect(mention('matrix:nonsense')).toBeUndefined();
  });
});
