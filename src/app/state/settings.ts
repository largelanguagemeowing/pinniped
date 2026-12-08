import { atom } from 'jotai';
import { VoiceTuning } from '../plugins/call/voiceTuning';
import type { ScreenShareContent, ScreenShareQuality } from '../plugins/call/types';
import type { SoundKind } from '../sound/bundles';
import { DEFAULT_MEDIA_EMBED_HOSTS } from '../utils/directGif';

const STORAGE_KEY = 'settings';
export type DateFormat =
  'D MMM YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY/MM/DD' | 'YYYY-MM-DD' | '';
export type MessageSpacing = '0' | '100' | '200' | '300' | '400' | '500';
/**
 * How power tag colors are shown on names: the color the room sets, theme colors per role, a tone
 * of the theme's text color, or none.
 */
export type RoleColorMode = 'operator' | 'palette' | 'tone' | 'off';
/** What the account menu offers: online, away (`unavailable`) or invisible (`offline`). */
export type PresenceChoice = 'online' | 'unavailable' | 'offline';
const isPresenceChoice = (value: unknown): value is PresenceChoice =>
  value === 'online' || value === 'unavailable' || value === 'offline';

export enum MessageLayout {
  Modern = 0,
  Compact = 1,
  Bubble = 2,
}

export interface Settings {
  themeId?: string;
  useSystemTheme: boolean;
  lightThemeId?: string;
  darkThemeId?: string;
  monochromeMode?: boolean;
  lowAnimationMode?: boolean;
  twitterEmoji: boolean;
  pageZoom: number;
  hideActivity: boolean;

  // MSC4320: impersonate Discord's local RPC pipe and publish activity as the
  // user's rich presence (desktop only, off by default).
  publishRichPresence: boolean;

  /** The browser's automatic gain control on the microphone, ahead of everything else. */
  callAutoGain: boolean;
  /** The browser's echo cancellation on the microphone; off by default, as it also thins out the voice. */
  callEchoCancellation: boolean;
  /** Mix the microphone down to one channel before it is sent. */
  callMonoMic: boolean;
  // Only send the microphone while it hears speech (applied by the call).
  // `Auto` follows the room's noise floor; otherwise `Threshold` (0-1) is the level.
  callVoiceGate: boolean;
  callVoiceGateAuto: boolean;
  callVoiceGateThreshold: number;
  // Fine tuning of the gate and the speaking indicator; stored partially, see withDefaultTuning.
  callVoiceTuning: Partial<VoiceTuning>;
  // Publish video as several quality layers (off: one high-quality stream).
  callSimulcast: boolean;
  // Screen share preset, picked when a share starts; see ScreenShareQuality.
  callScreenShare: ScreenShareQuality;
  // Under load a share keeps its frame rate (motion) or its sharpness (text).
  callScreenShareContent: ScreenShareContent;
  // Share the computer's audio with a screen share.
  callScreenShareAudio: boolean;
  /** Programs (executable file names) whose audio a screen share never carries, on Windows. */
  callScreenShareAudioExcluded: string[];
  /** Windows: the desktop helper runs in a console window with debug logging. */
  helperConsole: boolean;
  // Call devices, as enumerateDevices ids; '' = system default.
  callAudioInput: string;
  callAudioOutput: string;
  // Desktop global shortcuts for call actions, by action id (see features/call-hotkeys). Empty: none.
  callHotkeys: Partial<Record<'mute' | 'deafen', string>>;
  /** The call's Full Screen button fills the app window instead of the whole screen. */
  callWindowedFullscreen: boolean;

  isPeopleDrawer: boolean;
  showPresenceInMemberList: boolean;
  showPresenceInDMList: boolean;
  /** Preferred emoji skin tone: 0 is the default yellow, 1-5 are light to dark. */
  emojiSkinTone: number;
  memberSortFilterIndex: number;
  messageLayout: MessageLayout;
  messageSpacing: MessageSpacing;
  hideMembershipEvents: boolean;
  hideNickAvatarEvents: boolean;
  /** Hides the link cards an OOYE bridge posts after a message. */
  hideBridgedEmbeds: boolean;
  mediaAutoLoad: boolean;
  urlPreview: boolean;
  encUrlPreview: boolean;
  // Optional third-party preview server (stablecat preview tokens). Empty = own homeserver.
  urlPreviewServer: string;
  urlPreviewServerToken: string;
  /** Hosts whose GIF and video links are embedded in the timeline. */
  mediaEmbedHosts: string[];
  showHiddenEvents: boolean;
  legacyUsernameColor: boolean;
  roleColorMode: RoleColorMode;
  // Theme colors mode: give roles that are not a pure color one of the theme's accents each.
  spreadRoleColors: boolean;
  // Lightens or darkens colors other people set (role names, formatted text) until the theme can show them.
  readableColors: boolean;

  showNotifications: boolean;
  isNotificationSounds: boolean;
  notificationSoundBundle: string;
  // Legacy group switch for the event sounds; now only the default of those without their own.
  eventSounds: boolean;
  // Per-sound overrides (see SOUND_TOGGLES); a sound without one uses its default.
  soundToggles: Partial<Record<SoundKind, boolean>>;
  // Volume of the bundle sounds (ringing, messages, invites, events) and the call's own, 0-1.
  soundVolume: number;
  // Soundboard: how loud sounds you play are (to the call and to you), and the last played.
  soundboardVolume: number;
  soundboardRecent: string[];
  // Per participant, for you only (Matrix user IDs): how loud their voice is (0-1, default 1),
  // whether it is muted, and whether their soundboard sounds are muted.
  callUserVolumes: Record<string, number>;
  callMutedUsers: string[];
  callSoundboardMutedUsers: string[];

  hour24Clock: boolean;
  dateFormatString: string;

  autoJoinSpaceRooms: boolean;
  ignoreSpaceAutoJoin: boolean;
  idleDetection: boolean;
  /** Chosen in the account menu, for this device; every sync carries it, from the first. */
  chosenPresence: PresenceChoice;

  developerTools: boolean;
  /** Message range export, offered under Developer Tools. */
  messageExport: boolean;

  onlySignedDevices: boolean;
}

/** Programs a screen share never carries the audio of, until the list is changed. */
export const DEFAULT_SCREEN_SHARE_EXCLUDED = ['Discord.exe', 'Pinniped.exe'];

const defaultSettings: Settings = {
  themeId: undefined,
  useSystemTheme: true,
  lightThemeId: undefined,
  darkThemeId: undefined,
  monochromeMode: false,
  lowAnimationMode: false,
  twitterEmoji: true,
  pageZoom: 100,
  hideActivity: false,

  publishRichPresence: false,

  callAutoGain: false,
  callEchoCancellation: false,
  callMonoMic: false,
  callVoiceGate: false,
  callVoiceGateAuto: true,
  callVoiceGateThreshold: 0.45,
  callVoiceTuning: {},
  callSimulcast: false,
  callScreenShare: { resolution: '720p', fps: 60 },
  callScreenShareContent: 'motion',
  callScreenShareAudio: true,
  callScreenShareAudioExcluded: DEFAULT_SCREEN_SHARE_EXCLUDED,
  helperConsole: false,
  callAudioInput: '',
  callAudioOutput: '',
  callHotkeys: {},
  callWindowedFullscreen: false,

  isPeopleDrawer: true,
  showPresenceInMemberList: true,
  showPresenceInDMList: true,
  emojiSkinTone: 0,
  memberSortFilterIndex: 0,
  messageLayout: 0,
  messageSpacing: '400',
  hideMembershipEvents: false,
  hideNickAvatarEvents: true,
  hideBridgedEmbeds: false,
  mediaAutoLoad: true,
  urlPreview: true,
  encUrlPreview: false,
  urlPreviewServer: '',
  urlPreviewServerToken: '',
  mediaEmbedHosts: [...DEFAULT_MEDIA_EMBED_HOSTS],
  showHiddenEvents: false,
  legacyUsernameColor: false,
  roleColorMode: 'operator',
  spreadRoleColors: true,
  readableColors: true,

  showNotifications: true,
  isNotificationSounds: true,
  notificationSoundBundle: 'default',
  eventSounds: false,
  soundToggles: {},
  soundVolume: 0.6,
  soundboardVolume: 1,
  soundboardRecent: [],
  callUserVolumes: {},
  callMutedUsers: [],
  callSoundboardMutedUsers: [],

  hour24Clock: false,
  dateFormatString: 'D MMM YYYY',

  autoJoinSpaceRooms: false,
  ignoreSpaceAutoJoin: false,
  idleDetection: true,
  chosenPresence: 'online',

  developerTools: false,
  messageExport: false,

  onlySignedDevices: false,
};

/** Sound bundles that were removed, and the bundle their users move to. */
const MIGRATED_SOUND_BUNDLES: Record<string, string> = {
  skype: 'skype-classic-7x',
  'skype-classic': 'skype-classic-7x',
};

export const getSettings = () => {
  const settings = localStorage.getItem(STORAGE_KEY);
  if (settings === null) return defaultSettings;
  let saved: Settings;
  try {
    const parsed: unknown = JSON.parse(settings);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return defaultSettings;
    }
    saved = parsed as Settings;
  } catch {
    // This runs while the app's modules load: unreadable settings must not stop the app.
    return defaultSettings;
  }
  return {
    ...defaultSettings,
    ...saved,
    notificationSoundBundle:
      MIGRATED_SOUND_BUNDLES[saved.notificationSoundBundle] ?? saved.notificationSoundBundle,
    chosenPresence: isPresenceChoice(saved.chosenPresence)
      ? saved.chosenPresence
      : defaultSettings.chosenPresence,
  };
};

export const setSettings = (settings: Settings) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
};

const baseSettings = atom<Settings>(getSettings());
export const settingsAtom = atom<Settings, [Settings], undefined>(
  (get) => get(baseSettings),
  (get, set, update) => {
    set(baseSettings, update);
    setSettings(update);
  }
);
