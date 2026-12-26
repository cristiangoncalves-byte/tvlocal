import type { RefObject } from 'react';
import type { useIptvStore } from '../../hooks/useIptvStore';
import type { VideoPlayerHandle } from '../VideoPlayer';
import type { ModalTab } from '../PlaylistModal';

export interface LayoutShellProps {
  store: ReturnType<typeof useIptvStore>;
  playerRef: RefObject<VideoPlayerHandle | null>;
  multiStreamOpen: boolean;
  onOpenModal: (tab?: ModalTab) => void;
  onOpenSettings: () => void;
  onOpenMultiStream: () => void;
  onZap: (direction: 'prev' | 'next') => void;
  onCyclePlayerSize: () => void;
}
