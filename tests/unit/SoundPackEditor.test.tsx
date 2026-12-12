// @vitest-environment jsdom
import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IconButton } from 'folds';
import { SoundPackEditor } from '../../src/app/features/soundboard/SoundPackEditor';
import { SoundPack, SoundPackContent } from '../../src/app/plugins/sound-pack';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// style modules are built by a bundler plugin; any class name will do here
const anyStyle = vi.hoisted(
  () => () =>
    new Proxy({}, { has: () => true, get: (_t, key) => (key === 'then' ? undefined : () => 'c') })
);
vi.mock('../../src/app/styles/ContainerColor.css', anyStyle);
vi.mock('../../src/app/components/sequence-card/style.css', anyStyle);
vi.mock('../../src/app/styles/Text.css', anyStyle);
vi.mock('../../src/app/features/settings/styles.css', anyStyle);
vi.mock('../../src/app/features/soundboard/styles.css', anyStyle);

const client = vi.hoisted(() => ({
  mxcUrlToHttp: (mxc: string) => mxc.replace('mxc://', 'https://media.test/'),
}));
vi.mock('../../src/app/hooks/useMatrixClient', () => ({ useMatrixClient: () => client }));
vi.mock('../../src/app/hooks/useMediaAuthentication', () => ({
  useMediaAuthentication: () => true,
}));
// the picker's own board; it records what the picker would be told about a pick
type BoardProps = {
  onEmojiSelect: (unicode: string) => void;
  onCustomEmojiSelect: (mxc: string) => void;
};
const EmojiBoard = vi.hoisted(() => (_props: BoardProps) => null);
vi.mock('../../src/app/components/emoji-board', () => ({ EmojiBoard }));
vi.mock('folds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('folds')>()),
  PopOut: ({ content }: { content: React.ReactNode }) => content,
}));

const content: SoundPackContent = {
  sounds: {
    a: { url: 'mxc://hs/a', name: 'A' },
    b: { url: 'mxc://hs/b', name: 'B' },
  },
};

// object URLs that were created and not revoked yet
const live = new Set<string>();
let created = 0;
const players: { paused: boolean }[] = [];
let renderer: ReactTestRenderer;
const onUpdate = vi.fn<(content: SoundPackContent) => Promise<unknown>>();

class FakeAudio {
  paused = false;

  addEventListener() {}

  pause() {
    this.paused = true;
  }

  play() {
    return Promise.resolve();
  }

  constructor() {
    players.push(this);
  }
}

const buttons = (label: string) =>
  renderer.root.findAllByType(IconButton).filter((b) => b.props['aria-label'] === label);

beforeEach(async () => {
  live.clear();
  created = 0;
  players.length = 0;
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: () => {
      created += 1;
      const url = `blob:test/${created}`;
      live.add(url);
      return url;
    },
    revokeObjectURL: (url: string) => live.delete(url),
  });
  onUpdate.mockReset().mockResolvedValue(undefined);
  await act(async () => {
    renderer = create(
      <SoundPackEditor
        pack={new SoundPack('user', content)}
        canEdit
        imagePackRooms={[]}
        onUpdate={onUpdate}
      />
    );
  });
});

afterEach(() => {
  act(() => renderer.unmount());
  vi.unstubAllGlobals();
});

describe('SoundPackEditor changes', () => {
  it('does not carry a change that failed to save into the next one', async () => {
    onUpdate.mockRejectedValueOnce(new Error('offline'));

    await act(async () => buttons('Delete')[0].props.onClick());
    expect(onUpdate).toHaveBeenCalledTimes(1);
    await act(async () => buttons('Delete')[1].props.onClick());

    expect(onUpdate).toHaveBeenCalledTimes(2);
    // the first delete failed, so only the second one is in what is written now
    expect(Object.keys(onUpdate.mock.calls[1][0].sounds ?? {})).toEqual(['a']);
  });
});

describe('SoundPackEditor preview of a chosen file', () => {
  const chooseFile = async () => {
    const input = renderer.root.findByProps({ type: 'file' });
    const file = new File(['x'], 'beep.mp3', { type: 'audio/mpeg' });
    await act(async () => input.props.onChange({ currentTarget: { files: [file] } }));
  };
  const preview = () => act(async () => buttons('Preview chosen file')[0].props.onClick());

  it('keeps one object URL, for the preview that is current', async () => {
    await chooseFile();
    await preview();
    await preview();

    expect(created).toBe(2);
    expect(live.size).toBe(1);
    expect(players.map((p) => p.paused)).toEqual([true, false]);
  });

  it('keeps none once the editor is gone', async () => {
    await chooseFile();
    await preview();

    act(() => renderer.unmount());

    expect(live.size).toBe(0);
    renderer = create(<div />);
  });
});

describe('SoundPackEditor emoji', () => {
  // renames sound A with whatever the picker reports, and returns what is written
  const saveA = async (pick: (board: BoardProps) => void) => {
    await act(async () => buttons('Rename')[0].props.onClick());
    // the first board and form are A's; the add-sound form has the others
    const board = renderer.root.findAllByType(EmojiBoard)[0];
    await act(async () => pick(board.props));
    const [form] = renderer.root.findAllByType('form');
    await act(async () =>
      form.props.onSubmit({
        preventDefault() {},
        currentTarget: { elements: { namedItem: () => ({ value: 'A' }) } },
      })
    );
    expect(onUpdate).toHaveBeenCalledTimes(1);
    return onUpdate.mock.calls[0][0].sounds?.a;
  };

  it('stores a custom emoji as its mxc URL', async () => {
    const sound = await saveA((board) => board.onCustomEmojiSelect('mxc://hs/blobcat'));
    expect(sound?.emoji).toBe('mxc://hs/blobcat');
  });

  it('stores a unicode emoji as itself', async () => {
    const sound = await saveA((board) => board.onEmojiSelect('🐱'));
    expect(sound?.emoji).toBe('🐱');
  });

  it('does not store a pack image that is not Matrix media', async () => {
    const sound = await saveA((board) => board.onCustomEmojiSelect('https://example.org/cat.png'));
    expect(sound?.emoji).toBeUndefined();
  });

  it('shows a custom emoji as its image', async () => {
    await act(async () => {
      renderer.update(
        <SoundPackEditor
          pack={
            new SoundPack('user', {
              sounds: { a: { url: 'mxc://hs/a', name: 'A', emoji: 'mxc://hs/blobcat' } },
            })
          }
          canEdit
          imagePackRooms={[]}
          onUpdate={onUpdate}
        />
      );
    });
    const images = renderer.root.findAllByType('img');
    expect(images.map((img) => img.props.src)).toEqual(['https://media.test/hs/blobcat']);
  });
});
