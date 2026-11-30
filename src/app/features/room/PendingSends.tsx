import React, { ReactNode, useCallback } from 'react';
import { Avatar, Box, Icon, IconButton, Icons, ProgressBar, Text, color, config } from 'folds';
import { useAtomValue } from 'jotai';
import { IContent, Room } from 'matrix-js-sdk';
import {
  AvatarBase,
  BubbleLayout,
  CompactLayout,
  MessageBase,
  ModernLayout,
  Time,
  Username,
  UsernameBold,
} from '../../components/message';
import { UserAvatar } from '../../components/user-avatar';
import { getUploadErrorMessage } from '../../components/upload-card/uploadErrorMessage';
import { MessageLayout, MessageSpacing } from '../../state/settings';
import { PendingSend, roomIdToPendingSendsAtomFamily } from '../../state/room/pendingSends';
import { ReadyTile } from '../../state/room/composerTiles';
import { roomUploadAtomFamily } from '../../state/room/roomInputDrafts';
import { UploadStatus } from '../../state/upload';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useObjectURL } from '../../hooks/useObjectURL';
import { usePendingSendContext } from '../../hooks/usePendingSendContext';
import { bytesToSize, getFileTypeIcon } from '../../utils/common';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../utils/matrix';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../utils/room';
import { cancelPendingSend, removePendingFile, retryPendingSend } from './pendingSend';
import * as css from './PendingSends.css';

type PendingFileProps = {
  tile: ReadyTile;
  onRemove: () => void;
  onRetry: () => void;
};
function PendingFile({ tile, onRemove, onRetry }: PendingFileProps) {
  const { file, originalFile, metadata } = tile.item;
  const upload = useAtomValue(roomUploadAtomFamily(file));
  const previewUrl = useObjectURL(originalFile);
  const isImage = originalFile.type.startsWith('image');
  const isVideo = originalFile.type.startsWith('video');
  const blur = metadata.markedAsSpoiler ? 'blur(22px)' : undefined;

  return (
    <Box direction="Column" gap="200">
      {previewUrl && isImage && (
        <img
          className={css.PendingPreview}
          style={{ filter: blur }}
          src={previewUrl}
          alt={file.name}
        />
      )}
      {previewUrl && isVideo && (
        <video className={css.PendingPreview} style={{ filter: blur }} src={previewUrl} muted />
      )}
      <Box className={css.PendingFile} alignItems="Center" gap="300">
        <Icon src={getFileTypeIcon(Icons, file.type)} size="400" />
        <Box grow="Yes" direction="Column" gap="100" style={{ minWidth: 0 }}>
          <Box gap="200" alignItems="Baseline">
            <Text size="T300" truncate title={file.name}>
              {file.name}
            </Text>
            <Text size="T200" priority="300" style={{ flexShrink: 0 }}>
              {bytesToSize(file.size)}
            </Text>
          </Box>
          {upload.status === UploadStatus.Error ? (
            <Text role="alert" size="T200" style={{ color: color.Critical.Main }}>
              {getUploadErrorMessage(upload.error)}
            </Text>
          ) : (
            <ProgressBar
              variant="Secondary"
              size="300"
              min={0}
              max={file.size}
              value={
                upload.status === UploadStatus.Success
                  ? file.size
                  : upload.status === UploadStatus.Loading
                    ? upload.progress.loaded
                    : 0
              }
            />
          )}
        </Box>
        {upload.status === UploadStatus.Error && (
          <IconButton
            onClick={onRetry}
            aria-label="Retry Upload"
            variant="SurfaceVariant"
            radii="300"
            size="300"
          >
            <Icon src={Icons.Reload} size="100" />
          </IconButton>
        )}
        <IconButton
          onClick={onRemove}
          aria-label="Cancel Upload"
          variant="SurfaceVariant"
          radii="300"
          size="300"
        >
          <Icon src={Icons.Cross} size="100" />
        </IconButton>
      </Box>
    </Box>
  );
}

type PendingMessageProps = {
  room: Room;
  pending: PendingSend;
  messageLayout: MessageLayout;
  messageSpacing: MessageSpacing;
  hour24Clock: boolean;
  dateFormatString: string;
  renderCaption: (caption: IContent) => ReactNode;
};
function PendingMessage({
  room,
  pending,
  messageLayout,
  messageSpacing,
  hour24Clock,
  dateFormatString,
  renderCaption,
}: PendingMessageProps) {
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const context = usePendingSendContext(room.roomId);

  const senderId = mx.getUserId() ?? '';
  const senderName = getMemberDisplayName(room, senderId) ?? getMxIdLocalPart(senderId) ?? senderId;
  const avatarMxc = getMemberAvatarMxc(room, senderId);

  const handleRetry = useCallback(
    () => retryPendingSend(context, pending.id),
    [context, pending.id]
  );

  const headerJSX = (
    <Box
      gap="300"
      direction={messageLayout === MessageLayout.Compact ? 'RowReverse' : 'Row'}
      justifyContent="SpaceBetween"
      alignItems="Baseline"
      grow="Yes"
    >
      <Box alignItems="Center" gap="200">
        <Username>
          <Text as="span" size={messageLayout === MessageLayout.Bubble ? 'T300' : 'T400'} truncate>
            <UsernameBold>{senderName}</UsernameBold>
          </Text>
        </Username>
        {messageLayout === MessageLayout.Modern && (
          <Time
            ts={pending.ts}
            compact={false}
            hour24Clock={hour24Clock}
            dateFormatString={dateFormatString}
          />
        )}
      </Box>
      {messageLayout !== MessageLayout.Modern && (
        <Time
          ts={pending.ts}
          compact={messageLayout === MessageLayout.Compact}
          hour24Clock={hour24Clock}
          dateFormatString={dateFormatString}
        />
      )}
    </Box>
  );

  const avatarJSX = messageLayout !== MessageLayout.Compact && (
    <AvatarBase>
      <Avatar size="300">
        <UserAvatar
          userId={senderId}
          src={
            avatarMxc
              ? (mxcUrlToHttp(mx, avatarMxc, useAuthentication, 48, 48, 'crop') ?? undefined)
              : undefined
          }
          alt={senderName}
          renderFallback={() => <Icon size="200" src={Icons.User} filled />}
        />
      </Avatar>
    </AvatarBase>
  );

  const contentJSX = (
    <Box direction="Column" gap="200" className={css.PendingMessage}>
      {pending.caption && renderCaption(pending.caption)}
      {pending.tiles.map((tile) => (
        <PendingFile
          key={tile.id}
          tile={tile}
          onRemove={() =>
            pending.tiles.length === 1
              ? cancelPendingSend(context, pending.id)
              : removePendingFile(context, pending.id, tile)
          }
          onRetry={handleRetry}
        />
      ))}
      {pending.failure && (
        <Box alignItems="Center" gap="200" style={{ padding: `0 ${config.space.S100}` }}>
          <Text role="alert" size="T200" style={{ color: color.Critical.Main }}>
            {pending.failure}
          </Text>
          <IconButton
            onClick={handleRetry}
            aria-label="Retry Send"
            variant="SurfaceVariant"
            radii="300"
            size="300"
          >
            <Icon src={Icons.Reload} size="100" />
          </IconButton>
        </Box>
      )}
    </Box>
  );

  return (
    <MessageBase space={messageSpacing} data-pending-send={pending.id}>
      {messageLayout === MessageLayout.Compact && (
        <CompactLayout before={headerJSX}>{contentJSX}</CompactLayout>
      )}
      {messageLayout === MessageLayout.Bubble && (
        <BubbleLayout before={avatarJSX} header={headerJSX}>
          {contentJSX}
        </BubbleLayout>
      )}
      {messageLayout === MessageLayout.Modern && (
        <ModernLayout before={avatarJSX}>
          {headerJSX}
          {contentJSX}
        </ModernLayout>
      )}
    </MessageBase>
  );
}

type PendingSendsProps = Omit<PendingMessageProps, 'pending'>;
/** The room's sends that are still uploading, as messages at the end of the timeline. */
export function PendingSends(props: PendingSendsProps) {
  const pendings = useAtomValue(roomIdToPendingSendsAtomFamily(props.room.roomId));
  return (
    <>
      {pendings.map((pending) => (
        <PendingMessage key={pending.id} {...props} pending={pending} />
      ))}
    </>
  );
}
