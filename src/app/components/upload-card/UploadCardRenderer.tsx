import React from 'react';
import { Box, Icon, IconButton, Icons, Text } from 'folds';
import { useAtomValue, useStore } from 'jotai';
import * as css from './UploadCard.css';
import { UploadCardError } from './UploadCard';
import { getUploadErrorMessage } from './uploadErrorMessage';
import { UploadStatus } from '../../state/upload';
import { startItemUpload } from '../../state/room/uploadRunner';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { bytesToSize, getFileTypeIcon } from '../../utils/common';
import {
  roomUploadAtomFamily,
  TUploadItem,
  TUploadMetadata,
} from '../../state/room/roomInputDrafts';
import { useObjectURL } from '../../hooks/useObjectURL';

type PreviewMediaProps = {
  fileItem: TUploadItem;
};
function PreviewMedia({ fileItem }: PreviewMediaProps) {
  const { originalFile, metadata } = fileItem;
  const fileUrl = useObjectURL(originalFile);
  if (!fileUrl) return null;

  const style = {
    filter: metadata.markedAsSpoiler ? 'blur(22px)' : undefined,
  };
  if (originalFile.type.startsWith('video')) {
    return <video className={css.UploadTileMedia} style={style} src={fileUrl} muted />;
  }
  return (
    <img className={css.UploadTileMedia} style={style} alt={originalFile.name} src={fileUrl} />
  );
}

type UploadCardRendererProps = {
  fileItem: TUploadItem;
  setMetadata: (fileItem: TUploadItem, metadata: TUploadMetadata) => void;
  onRemove: () => void;
};
/**
 * A file picked for the next message. Its upload runs in the background from the moment it is
 * ready (see `startItemUpload`), so the tile only says so when that went wrong.
 */
export function UploadCardRenderer({ fileItem, setMetadata, onRemove }: UploadCardRendererProps) {
  const mx = useMatrixClient();
  const store = useStore();

  const upload = useAtomValue(roomUploadAtomFamily(fileItem.file));
  const { metadata, file } = fileItem;
  const failed = upload.status === UploadStatus.Error;

  const isMedia =
    fileItem.originalFile.type.startsWith('image') ||
    fileItem.originalFile.type.startsWith('video');

  const handleSpoiler = () => {
    setMetadata(fileItem, { ...metadata, markedAsSpoiler: !metadata.markedAsSpoiler });
  };

  return (
    <Box className={css.UploadTile} direction="Column" gap="100">
      <Box className={css.UploadTileFrame} data-failed={failed}>
        {isMedia ? (
          <PreviewMedia fileItem={fileItem} />
        ) : (
          <Icon src={getFileTypeIcon(Icons, file.type)} size="400" />
        )}
        <Box className={css.UploadTileActions}>
          {isMedia && !failed && (
            <IconButton
              onClick={handleSpoiler}
              aria-label="Mark as spoiler"
              aria-pressed={metadata.markedAsSpoiler}
              variant={metadata.markedAsSpoiler ? 'Warning' : 'SurfaceVariant'}
              radii="300"
              size="300"
            >
              <Icon src={Icons.EyeBlind} size="100" />
            </IconButton>
          )}
          {failed && (
            <IconButton
              onClick={() => startItemUpload(mx, store, fileItem)}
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
            aria-label="Remove File"
            variant="Critical"
            radii="300"
            size="300"
          >
            <Icon src={Icons.Delete} size="100" />
          </IconButton>
        </Box>
      </Box>
      <Text size="T300" truncate title={file.name}>
        {file.name}
      </Text>
      {failed ? (
        <UploadCardError>
          <Text
            className={css.UploadTileErrorText}
            role="alert"
            size="T200"
            title={getUploadErrorMessage(upload.error)}
          >
            {getUploadErrorMessage(upload.error)}
          </Text>
        </UploadCardError>
      ) : (
        <Text size="T200" priority="300">
          {bytesToSize(file.size)}
        </Text>
      )}
    </Box>
  );
}
