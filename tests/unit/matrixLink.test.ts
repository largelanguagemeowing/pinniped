import { describe, expect, it } from 'vitest';
import { parseMatrixUri, testMatrixUri } from '../../src/app/plugins/matrix-uri';
import { parseMatrixLink, testMatrixLink } from '../../src/app/plugins/matrix-link';

describe('parseMatrixUri', () => {
  it('reads a user', () => {
    expect(parseMatrixUri('matrix:u/alice:example.org')).toEqual({
      type: 'user',
      userId: '@alice:example.org',
    });
  });

  it('reads a room alias and a room id, with via servers', () => {
    expect(parseMatrixUri('matrix:r/room:example.org?via=a.org&via=b.org')).toEqual({
      type: 'room',
      roomIdOrAlias: '#room:example.org',
      viaServers: ['a.org', 'b.org'],
    });
    expect(parseMatrixUri('matrix:roomid/abc:example.org')).toEqual({
      type: 'room',
      roomIdOrAlias: '!abc:example.org',
      viaServers: undefined,
    });
  });

  it('reads an event in a room id or an alias', () => {
    expect(parseMatrixUri('matrix:roomid/abc:x.org/e/ev1?via=x.org')).toEqual({
      type: 'event',
      roomIdOrAlias: '!abc:x.org',
      eventId: '$ev1',
      viaServers: ['x.org'],
    });
    expect(parseMatrixUri('matrix:r/room:x.org/e/ev1')).toMatchObject({
      type: 'event',
      roomIdOrAlias: '#room:x.org',
    });
  });

  it('decodes percent escapes and ignores action and fragment', () => {
    expect(parseMatrixUri('matrix:u/al%C3%AFce:x.org?action=chat#frag')).toEqual({
      type: 'user',
      userId: '@alïce:x.org',
    });
  });

  it('accepts identifiers that already carry their sigil and any scheme case', () => {
    expect(parseMatrixUri('MATRIX:u/%40alice:x.org')).toMatchObject({ userId: '@alice:x.org' });
  });

  it('accepts a room id without a server part', () => {
    expect(parseMatrixUri('matrix:roomid/abcdef')).toMatchObject({ roomIdOrAlias: '!abcdef' });
  });

  it.each([
    'matrix:',
    'matrix:u/',
    'matrix:u/alice',
    'matrix:u/alice:x.org/e/ev',
    'matrix:x/alice:x.org',
    'matrix:r/room:x.org/e',
    'matrix:r/room:x.org/e/ev/extra',
    'matrix:r/room:x.org/f/ev',
    'matrix:u/bad%E0%A4%A:x.org',
    'matrix://host/u/alice:x.org',
    'matrix:/u/alice:x.org',
    'https://matrix.to/#/@a:x.org',
    'notmatrix:u/alice:x.org',
  ])('rejects %s', (href) => {
    expect(parseMatrixUri(href)).toBeUndefined();
  });
});

describe('parseMatrixLink', () => {
  it('reads matrix.to links and matrix: URIs into the same shape', () => {
    expect(parseMatrixLink('https://matrix.to/#/@alice:x.org')).toEqual(
      parseMatrixLink('matrix:u/alice:x.org')
    );
    expect(parseMatrixLink('https://matrix.to/#/#room:x.org?via=a.org')).toEqual(
      parseMatrixLink('matrix:r/room:x.org?via=a.org')
    );
    expect(parseMatrixLink('https://matrix.to/#/!id:x.org/$ev?via=a.org')).toEqual(
      parseMatrixLink('matrix:roomid/id:x.org/e/ev?via=a.org')
    );
  });

  it('recognises both forms and nothing else', () => {
    expect(testMatrixLink('https://matrix.to/#/@a:x.org')).toBe(true);
    expect(testMatrixLink('matrix:u/a:x.org')).toBe(true);
    expect(testMatrixLink('https://example.org')).toBe(false);
    expect(testMatrixUri('https://matrix.to/#/@a:x.org')).toBe(false);
  });

  it('gives undefined for a matrix.to link that is no mention', () => {
    expect(parseMatrixLink('https://matrix.to/#/')).toBeUndefined();
  });
});

describe('matrix: links in message HTML', () => {
  it('survive sanitising', async () => {
    const { sanitizeCustomHtml } = await import('../../src/app/utils/sanitize');
    expect(sanitizeCustomHtml('<a href="matrix:u/alice:x.org">Alice</a>')).toContain(
      'href="matrix:u/alice:x.org"'
    );
  });

  it('keeps javascript: links out', async () => {
    const { sanitizeCustomHtml } = await import('../../src/app/utils/sanitize');
    expect(sanitizeCustomHtml('<a href="javascript:alert(1)">x</a>')).not.toContain('javascript');
  });

  it('become mentions when edited', async () => {
    const { htmlToEditorInput } = await import('../../src/app/components/editor/input');
    const [paragraph] = htmlToEditorInput(
      '<p><a href="matrix:u/alice:x.org">Alice</a> and <a href="matrix:r/room:x.org?via=a.org">room</a></p>'
    ) as unknown as { children: Record<string, unknown>[] }[];
    const mentions = paragraph.children.filter((child) => child.type === 'mention');
    expect(mentions).toMatchObject([
      { id: '@alice:x.org' },
      { id: '#room:x.org', eventId: undefined, viaServers: ['a.org'] },
    ]);
  });
});
