import React, { ReactNode, SyntheticEvent, useEffect, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Chip,
  Icon,
  Icons,
  Spinner,
  Text,
  Tooltip,
  TooltipProvider,
  as,
} from 'folds';
import classNames from 'classnames';
import { BlurhashCanvas } from 'react-blurhash';
import FileSaver from 'file-saver';
import { EncryptedAttachmentInfo } from 'browser-encrypt-attachment';
import {
  IThumbnailContent,
  IVideoInfo,
  MATRIX_BLUR_HASH_PROPERTY_NAME,
} from '../../../../types/matrix/common';
import * as css from './style.css';
import { AsyncStatus, useAsyncLoad } from '../../../hooks/useAsyncCallback';
import { AttachmentLoadError } from './AttachmentLoadError';
import { MediaLoadProgress } from './MediaLoadProgress';
import { bytesToSize, millisecondsToMinutesAndSeconds } from '../../../utils/common';
import { discardMedia } from '../../../utils/cachedMedia';
import { useMediaLoader } from '../../../hooks/useMediaLoader';
import { useObjectURL } from '../../../hooks/useObjectURL';
import { validBlurHash } from '../../../utils/blurHash';

type RenderVideoProps = {
  title: string;
  src: string;
  onLoadedMetadata: (event: SyntheticEvent<HTMLVideoElement>) => void;
  onError: (event: SyntheticEvent<HTMLVideoElement>) => void;
};
type VideoContentProps = {
  body: string;
  /** Name the file is saved under when this browser can't play it. */
  filename: string;
  mimeType: string;
  url: string;
  info: IVideoInfo & IThumbnailContent;
  encInfo?: EncryptedAttachmentInfo;
  autoPlay?: boolean;
  markedAsSpoiler?: boolean;
  spoilerReason?: string;
  renderThumbnail?: () => ReactNode;
  renderVideo: (props: RenderVideoProps) => ReactNode;
};
export const VideoContent = as<'div', VideoContentProps>(
  (
    {
      className,
      body,
      filename,
      mimeType,
      url,
      info,
      encInfo,
      autoPlay: autoPlayProp,
      markedAsSpoiler,
      spoilerReason,
      renderThumbnail,
      renderVideo,
      ...props
    },
    ref
  ) => {
    const blurHash = validBlurHash(info.thumbnail_info?.[MATRIX_BLUR_HASH_PROPERTY_NAME]);

    const [load, setLoad] = useState(false);
    const [error, setError] = useState(false);
    const [unplayable, setUnplayable] = useState(false);
    const [blurred, setBlurred] = useState(markedAsSpoiler ?? false);

    const media = useMediaLoader({ mxc: url, mimeType, encInfo }, 'abandon');
    const [srcState, loadSrc] = useAsyncLoad(media.load);
    const src = useObjectURL(srcState.status === AsyncStatus.Success ? srcState.data : undefined);

    // An event names only the container (video/mp4), not the codecs, so whether this browser can
    // play a video shows only once it tries: a picture it can't decode (H.265 without a decoder
    // for it) loads as sound alone, with no size, or fails as an unsupported source.
    const handleLoad = (event: SyntheticEvent<HTMLVideoElement>) => {
      if (event.currentTarget.videoWidth === 0) setUnplayable(true);
      else setLoad(true);
    };
    const handleError = (event: SyntheticEvent<HTMLVideoElement>) => {
      const { error: mediaError } = event.currentTarget;
      if (mediaError && mediaError.code === mediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
        setUnplayable(true);
        return;
      }
      // the element could not play this blob; a retry must not get it back from the cache
      if (srcState.status === AsyncStatus.Success) discardMedia(srcState.data);
      setLoad(false);
      setError(true);
    };

    const handleRetry = () => {
      setError(false);
      loadSrc();
    };

    useEffect(() => {
      if (autoPlayProp ?? true) loadSrc();
    }, [autoPlayProp, loadSrc]);

    return (
      <Box className={classNames(css.RelativeBase, className)} {...props} ref={ref}>
        {typeof blurHash === 'string' && !load && (
          <BlurhashCanvas
            style={{ width: '100%', height: '100%' }}
            width={32}
            height={32}
            hash={blurHash}
            punch={1}
          />
        )}
        {renderThumbnail && !load && (
          <Box
            className={classNames(css.AbsoluteContainer, blurred && css.Blur)}
            alignItems="Center"
            justifyContent="Center"
          >
            {renderThumbnail()}
          </Box>
        )}
        {!autoPlayProp && !blurred && srcState.status === AsyncStatus.Idle && (
          <Box className={css.AbsoluteContainer} alignItems="Center" justifyContent="Center">
            <Button
              variant="Secondary"
              fill="Solid"
              radii="300"
              size="300"
              onClick={loadSrc}
              before={<Icon size="Inherit" src={Icons.Play} filled />}
            >
              <Text size="B300">Watch</Text>
            </Button>
          </Box>
        )}
        {src && !unplayable && (
          <Box className={classNames(css.AbsoluteContainer, blurred && css.Blur)}>
            {renderVideo({
              title: body,
              src,
              onLoadedMetadata: handleLoad,
              onError: handleError,
            })}
          </Box>
        )}
        {blurred && !error && srcState.status !== AsyncStatus.Error && (
          <Box className={css.AbsoluteContainer} alignItems="Center" justifyContent="Center">
            <TooltipProvider
              tooltip={
                typeof spoilerReason === 'string' && (
                  <Tooltip variant="Secondary">
                    <Text>{spoilerReason}</Text>
                  </Tooltip>
                )
              }
              position="Top"
              align="Center"
            >
              {(triggerRef) => (
                <Chip
                  ref={triggerRef}
                  variant="Secondary"
                  radii="Pill"
                  size="500"
                  outlined
                  onClick={() => {
                    setBlurred(false);
                  }}
                >
                  <Text size="B300">Spoiler</Text>
                </Chip>
              )}
            </TooltipProvider>
          </Box>
        )}
        {(srcState.status === AsyncStatus.Loading || srcState.status === AsyncStatus.Success) &&
          !load &&
          !unplayable &&
          !blurred && (
            <Box
              className={css.AbsoluteContainer}
              alignItems="Center"
              justifyContent="Center"
              gap="200"
            >
              <Spinner variant="Secondary" />
              <MediaLoadProgress url={media.httpUrl} />
            </Box>
          )}
        {unplayable && !blurred && srcState.status === AsyncStatus.Success && (
          <Box
            className={css.AbsoluteContainer}
            direction="Column"
            alignItems="Center"
            justifyContent="Center"
            gap="200"
            role="alert"
          >
            <Badge variant="Secondary" fill="Solid">
              <Text size="L400">Can&apos;t play this format here</Text>
            </Badge>
            <Button
              variant="Secondary"
              fill="Solid"
              radii="300"
              size="300"
              onClick={() => FileSaver.saveAs(srcState.data, filename)}
              before={<Icon size="Inherit" src={Icons.Download} />}
            >
              <Text size="B300">Download</Text>
            </Button>
          </Box>
        )}
        {(error || srcState.status === AsyncStatus.Error) && (
          <Box className={css.AbsoluteContainer} alignItems="Center" justifyContent="Center">
            <AttachmentLoadError
              error={srcState.status === AsyncStatus.Error ? srcState.error : undefined}
              onRetry={handleRetry}
              size="300"
            />
          </Box>
        )}
        {!load && typeof info.size === 'number' && (
          <Box
            className={css.AbsoluteFooter}
            justifyContent="SpaceBetween"
            alignContent="Center"
            gap="200"
          >
            {typeof info.duration === 'number' && (
              <Badge variant="Secondary" fill="Soft">
                <Text size="L400">{millisecondsToMinutesAndSeconds(info.duration)}</Text>
              </Badge>
            )}
            <Badge variant="Secondary" fill="Soft" style={{ marginLeft: 'auto' }}>
              <Text size="L400">{bytesToSize(info.size)}</Text>
            </Badge>
          </Box>
        )}
      </Box>
    );
  }
);
