// @vitest-environment jsdom
import React from 'react';
import { act, create, ReactTestInstance } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { UrlPreviewCard } from '../../src/app/components/url-preview/UrlPreviewCard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// style modules are built by a bundler plugin; each export is named after itself
const anyStyle = vi.hoisted(
  () => () =>
    new Proxy({}, { has: () => true, get: (_t, key) => (key === 'then' ? undefined : String(key)) })
);
vi.mock('../../src/app/components/url-preview/UrlPreview.css', anyStyle);
vi.mock('../../src/app/components/url-preview/UrlPreviewPost.css', anyStyle);

const preview = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock('../../src/app/utils/urlPreviewServer', () => ({
  getUrlPreview: async () => preview.current,
}));
// one client object for every render, as the app has; a new one would reload the preview
const client = vi.hoisted(() => ({
  mxcUrlToHttp: (mxc: string, w?: number, h?: number) =>
    `https://hs.example/_matrix/media/${mxc.slice(6)}${w ? `?width=${w}&height=${h}` : ''}`,
}));
vi.mock('../../src/app/hooks/useMatrixClient', () => ({ useMatrixClient: () => client }));
vi.mock('../../src/app/hooks/useMediaAuthentication', () => ({
  useMediaAuthentication: () => false,
}));
vi.mock('../../src/app/components/ImageOverlay', () => ({ ImageOverlay: () => null }));
vi.mock('../../src/app/components/image-viewer', () => ({ ImageViewer: () => null }));

const tenor = {
  'og:title': 'Get Real GIF - Get Real - Discover & Share GIFs',
  'og:description': 'Click to view the GIF',
  'og:site_name': 'Tenor',
  'og:type': 'video.other',
  'og:video': 'https://media.tenor.com/Bz5pfRIu81oAAAPs/get-real.webm',
  'og:image': 'mxc://hs.example/gif',
  'og:image:type': 'image/gif',
  'og:image:width': 491,
  'og:image:height': 498,
};
// Synapse's preview of a GitLab sign-in page: its only <img> is a lazy-load placeholder, a 1x1 GIF
const gitlabSignIn = {
  'og:title': 'Sign in · GitLab',
  'og:description': 'GitLab Community Edition',
  'og:image:width': 1,
  'og:image:height': 1,
  'og:image': 'mxc://hs.example/placeholder',
  'og:image:type': 'image/gif',
  'matrix:image:size': 37,
};
const article = {
  'og:title': 'An article',
  'og:description': 'About things',
  'og:image': 'mxc://hs.example/photo',
  'og:image:type': 'image/jpeg',
  'og:image:width': 800,
  'og:image:height': 400,
};

// the text a reader sees; attributes such as the image's alt text are no part of it
const visibleText = (node: unknown): string => {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(visibleText).join(' ');
  if (node && typeof node === 'object')
    return visibleText((node as { children?: unknown }).children);
  return '';
};

const render = async (content: Record<string, unknown>) => {
  preview.current = content;
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<UrlPreviewCard url="https://tenor.com/view/get-real-gif-26176788" ts={1} />);
  });
  const imgs = () => tree.root.findAll((n: ReactTestInstance) => n.type === 'img');
  return {
    text: visibleText(tree.toJSON()),
    imgSrcs: imgs().map((i) => i.props.src as string),
    failImage: async () => {
      await act(async () => imgs()[0].props.onError());
      return visibleText(tree.toJSON());
    },
  };
};

describe('UrlPreviewCard', () => {
  it('shows a GIF page as its animation alone', async () => {
    const { text, imgSrcs } = await render(tenor);
    expect(imgSrcs).toHaveLength(1);
    expect(new URL(imgSrcs[0]).searchParams.get('animated')).toBe('true');
    expect(text).not.toContain('Click to view the GIF');
    expect(text).not.toContain('Discover');
  });

  it('keeps the text of a page whose image is no GIF, with a still thumbnail', async () => {
    const { text, imgSrcs } = await render(article);
    expect(text).toContain('An article');
    expect(text).toContain('About things');
    expect(new URL(imgSrcs[0]).searchParams.has('animated')).toBe(false);
  });

  it('shows no animation for a preview without an image that says it is a GIF', async () => {
    const { text } = await render({ ...tenor, 'og:image:type': undefined });
    expect(text).toContain('Click to view the GIF');
  });

  it('keeps the text of a page whose only GIF is one of its images', async () => {
    const { text, imgSrcs } = await render(gitlabSignIn);
    expect(text).toContain('Sign in · GitLab');
    expect(text).toContain('GitLab Community Edition');
    expect(new URL(imgSrcs[0]).searchParams.has('animated')).toBe(false);
  });

  it("shows a GIF page's text once its animation fails to load", async () => {
    const { failImage } = await render(tenor);
    // the thumbnail fails, then the full image
    await failImage();
    const text = await failImage();
    expect(text).toContain('Get Real GIF');
  });
});
