// @vitest-environment jsdom
import React from 'react';
import { act, create } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { RenderMessageContent } from '../../src/app/components/RenderMessageContent';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Heavy leaf components are stand-ins named after themselves; MNotice asks for the previews of
// one link the way the real one does for the links in its body.
const stubs = vi.hoisted(
  () =>
    new Proxy(
      {},
      {
        has: () => true,
        get: (_t, key) => {
          if (key === 'then') return undefined;
          if (key === 'MNotice') {
            return ({ renderUrlsPreview }: { renderUrlsPreview?: (urls: string[]) => unknown }) =>
              renderUrlsPreview?.(['https://a.org/x']) ?? 'no previews';
          }
          return String(key);
        },
      }
    )
);
vi.mock('../../src/app/components/message', () => stubs);
vi.mock('../../src/app/components/url-preview', () => stubs);
vi.mock('../../src/app/components/media', () => stubs);
vi.mock('../../src/app/components/media/VideoPlayer', () => stubs);
vi.mock('../../src/app/components/image-viewer', () => stubs);
vi.mock('../../src/app/components/Pdf-viewer', () => stubs);
vi.mock('../../src/app/components/text-viewer', () => stubs);
vi.mock('../../src/app/components/message/content/DirectGifContent', () => stubs);

const card = {
  msgtype: 'm.notice',
  body: '| ## Title https://a.org/x',
  formatted_body: '<blockquote><p><a href="https://a.org/x">Title</a></p></blockquote>',
};
const plain = { msgtype: 'm.notice', body: 'see https://a.org/x' };

const render = (content: Record<string, unknown>) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <RenderMessageContent
        displayName="a"
        msgType="m.notice"
        ts={1}
        getContent={() => content as never}
        urlPreview
        htmlReactParserOptions={{}}
        linkifyOpts={{}}
      />
    );
  });
  return JSON.stringify(tree.toJSON());
};

describe('RenderMessageContent notices', () => {
  it('previews the links of an ordinary notice', () => {
    expect(render(plain)).toContain('UrlPreviewCard');
  });

  it('does not preview the links of a bridged link card', () => {
    expect(render(card)).toContain('no previews');
  });
});
