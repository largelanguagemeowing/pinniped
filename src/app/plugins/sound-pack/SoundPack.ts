import { PackSound, SoundMode, SoundPackContent } from './types';
import { isMxcUrl } from '../../utils/mxc';

/** What a sound shows next to its name. */
export type SoundEmoji = { kind: 'unicode'; text: string } | { kind: 'custom'; url: string };

/** Reads a pack's `emoji` value; an mxc URL names a custom emoji's image. */
export const parseSoundEmoji = (value: unknown): SoundEmoji | undefined => {
  if (typeof value !== 'string' || !value) return undefined;
  return isMxcUrl(value) ? { kind: 'custom', url: value } : { kind: 'unicode', text: value };
};

/** The pack's `emoji` value for a sound emoji. */
export const soundEmojiKey = (emoji: SoundEmoji): string =>
  emoji.kind === 'custom' ? emoji.url : emoji.text;

export type Sound = {
  /** Unique across packs: `<packId>/<soundId>`. */
  key: string;
  packId: string;
  id: string;
  url: string;
  /** Decryption info when the file is stored encrypted. */
  file?: PackSound['file'];
  name: string;
  emoji?: SoundEmoji;
  mode: SoundMode;
  /** Milliseconds, when known. */
  duration?: number;
};

export type SoundPackAddress = { roomId: string };

const parseSound = (packId: string, id: string, sound: PackSound): Sound | undefined => {
  if (typeof sound?.url !== 'string' || !isMxcUrl(sound.url)) return undefined;
  return {
    key: `${packId}/${id}`,
    packId,
    id,
    url: sound.url,
    file: sound.file && typeof sound.file === 'object' ? sound.file : undefined,
    name: typeof sound.name === 'string' && sound.name ? sound.name : id,
    emoji: parseSoundEmoji(sound.emoji),
    mode: sound.mode === 'cut' ? 'cut' : 'add',
    duration: typeof sound.info?.duration === 'number' ? sound.info.duration : undefined,
  };
};

export class SoundPack {
  public readonly sounds: Sound[];

  constructor(
    public readonly id: string,
    public readonly content: SoundPackContent,
    /** Set for room and space packs. */
    public readonly address?: SoundPackAddress
  ) {
    this.sounds = Object.entries(content.sounds ?? {})
      .map(([soundId, sound]) => parseSound(id, soundId, sound))
      .filter((s): s is Sound => s !== undefined)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get name(): string | undefined {
    const { display_name: name } = this.content.pack ?? {};
    return typeof name === 'string' && name ? name : undefined;
  }

  get avatar(): string | undefined {
    const { avatar_url: avatar } = this.content.pack ?? {};
    return typeof avatar === 'string' ? avatar : undefined;
  }
}
