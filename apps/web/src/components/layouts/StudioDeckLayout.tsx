import { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Bell,
  BellRing,
  GripVertical,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { fuzzyFilterChannels, getNowAndNextPrograms, type Channel } from '@tv-local/core';
import { VideoPlayer } from '../VideoPlayer';
import { hasLocalProxy, isDesktopApp, toProxiedUrl } from '../../utils/network';
import type { LayoutShellProps } from './types';

type StudioView = 'epg' | 'multiview' | 'vod' | 'series';
type MosaicMode = '1x1' | '2x1' | '1+3' | '2x2';

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function isDirectVideo(url: string): boolean {
  const clean = url.split('?')[0].toLowerCase();
  return ['.mp4', '.webm', '.mov', '.m4v', '.mkv'].some((ext) => clean.endsWith(ext));
}

interface StudioTileProps {
  index: number;
  channel: Channel | null;
  hasAudio: boolean;
  isSelected: boolean;
  onActivateAudio: () => void;
  onSelect: () => void;
  onDropChannel: (channelId: string) => void;
  onClear: () => void;
}

function StudioStreamTile({
  index,
  channel,
  hasAudio,
  isSelected,
  onActivateAudio,
  onSelect,
  onDropChannel,
  onClear,
}: StudioTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [useProxy, setUseProxy] = useState(() => isDesktopApp());

  useEffect(() => {
    setUseProxy(isDesktopApp());
  }, [channel?.id, channel?.url]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel?.url) return;

    let cancelled = false;
    const targetUrl = useProxy ? toProxiedUrl(channel.url) : channel.url;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (!isDirectVideo(channel.url) && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: channel.kind === 'live',
        backBufferLength: 30,
      });
      hlsRef.current = hls;
      hls.loadSource(targetUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!cancelled) video.play().catch(() => undefined);
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (cancelled || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !useProxy && hasLocalProxy()) {
          setUseProxy(true);
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        }
      });
    } else {
      video.src = targetUrl;
      video.play().catch(() => undefined);
    }

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [channel?.id, channel?.url, channel?.kind, useProxy]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = !hasAudio;
    }
  }, [hasAudio]);

  return (
    <div
      className={`studio-mv-tile ${hasAudio && channel ? 'audio-on' : ''} ${isSelected ? 'selected' : ''} ${dragOver ? 'drag-over' : ''}`}
      onClick={() => {
        onSelect();
        if (channel) onActivateAudio();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const chId = e.dataTransfer.getData('text/tvlocal-channel');
        if (chId) onDropChannel(chId);
      }}
    >
      <div className="studio-mv-hud-top" onClick={(e) => e.stopPropagation()}>
        <div className="studio-mv-badges">
          {channel && channel.kind === 'live' && <span className="studio-live-pill">AO VIVO</span>}
          <span className="studio-tile-name mono">
            {String(index + 1).padStart(2, '0')} • {channel ? channel.name : 'Vazio'}
          </span>
          {channel && (
            <button
              type="button"
              className={`studio-audio-pill ${hasAudio ? 'active' : ''}`}
              onClick={onActivateAudio}
            >
              {hasAudio ? <Volume2 size={11} /> : <VolumeX size={11} />}
              {hasAudio ? 'ÁUDIO ATIVO' : 'MUDO'}
            </button>
          )}
        </div>
        <div className="studio-mv-right">
          <span className="studio-meta-tag mono">{channel ? (useProxy ? 'PROXY' : 'HLS') : 'DROP'}</span>
          {channel && (
            <button type="button" className="studio-clear-btn" title="Limpar tela" onClick={onClear}>
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {channel ? (
        <video
          ref={videoRef}
          className="studio-mv-video"
          playsInline
          muted={!hasAudio}
          onError={() => {
            if (!useProxy && hasLocalProxy()) setUseProxy(true);
          }}
        />
      ) : (
        <div className="studio-mv-empty">
          <Tv size={24} />
          <span>Arraste um canal da esquerda ou clique aqui</span>
        </div>
      )}
    </div>
  );
}

export function StudioDeckLayout({
  store,
  playerRef,
  multiStreamOpen,
  onOpenModal,
  onOpenSettings,
  onZap,
  onCyclePlayerSize,
}: LayoutShellProps) {
  const [studioView, setStudioView] = useState<StudioView>('epg');
  const [zapQuery, setZapQuery] = useState('');
  const [railCategory, setRailCategory] = useState('Todas');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [mosaicMode, setMosaicMode] = useState<MosaicMode>('1+3');
  const [activeAudioSlot, setActiveAudioSlot] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [mosaicSlots, setMosaicSlots] = useState<Array<Channel | null>>([
    null,
    null,
    null,
    null,
  ]);
  const zapInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        zapInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Pre-seed Multi-View slots on entering Multi-View for the first time
  useEffect(() => {
    if (studioView !== 'multiview') return;
    setMosaicSlots((prev) => {
      if (prev.some(Boolean)) return prev;
      const pool = store.liveChannels;
      const first = store.activeChannel ?? pool[0] ?? null;
      const others = pool.filter((c) => c.id !== first?.id);
      return [first, others[0] ?? null, others[1] ?? null, others[2] ?? null];
    });
  }, [studioView, store.liveChannels, store.activeChannel]);

  const liveCategories = useMemo(() => {
    const set = new Set<string>();
    for (const ch of store.liveChannels) set.add(ch.group);
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [store.liveChannels]);

  const railChannels = useMemo(() => {
    const base =
      railCategory === 'Todas'
        ? store.liveChannels
        : store.liveChannels.filter((c) => c.group === railCategory);
    return fuzzyFilterChannels(base, zapQuery).items;
  }, [store.liveChannels, railCategory, zapQuery]);

  const activeChannelIndex = store.activeChannel
    ? railChannels.findIndex((c) => c.id === store.activeChannel?.id)
    : -1;

  // 3-hour EPG timeline window (aligned to half-hour)
  const timelineWindow = useMemo(() => {
    const d = new Date(nowTick);
    d.setSeconds(0, 0);
    const min = d.getMinutes() < 30 ? 0 : 30;
    d.setMinutes(min);
    const start = d.getTime() - 30 * 60 * 1000;
    const end = start + 3 * 60 * 60 * 1000;
    const slots: number[] = [];
    for (let t = start; t < end; t += 30 * 60 * 1000) slots.push(t);
    const nowPct = Math.min(100, Math.max(0, ((nowTick - start) / (end - start)) * 100));
    return { start, end, total: end - start, slots, nowPct };
  }, [Math.floor(nowTick / 30000)]);

  const reminderIdSet = useMemo(
    () => new Set(store.autoZapReminders.map((r) => r.id)),
    [store.autoZapReminders],
  );

  const visibleMosaicCount = mosaicMode === '1x1' ? 1 : mosaicMode === '2x1' ? 2 : 4;

  const handleAssignChannelToSlot = (slotIdx: number, ch: Channel) => {
    setMosaicSlots((prev) => prev.map((item, i) => (i === slotIdx ? ch : item)));
    setSelectedSlot((slotIdx + 1) % visibleMosaicCount);
  };

  const handleZapSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = zapQuery.trim();
    if (!trimmed) return;
    if (/^\d+$/.test(trimmed)) {
      const idx = Number(trimmed) - 1;
      if (idx >= 0 && idx < railChannels.length) {
        const target = railChannels[idx];
        if (studioView === 'multiview') {
          handleAssignChannelToSlot(selectedSlot, target);
        } else {
          store.playChannel(target);
          setStudioView('epg');
        }
        setZapQuery('');
      }
      return;
    }
    if (railChannels[0]) {
      if (studioView === 'multiview') handleAssignChannelToSlot(selectedSlot, railChannels[0]);
      else {
        store.playChannel(railChannels[0]);
        setStudioView('epg');
      }
    }
  };

  const catalogItems = studioView === 'vod' ? store.vodChannels : store.seriesChannels;
  const filteredCatalog = useMemo(
    () => fuzzyFilterChannels(catalogItems, zapQuery).items.slice(0, 180),
    [catalogItems, zapQuery],
  );

  const proxyActive = isDesktopApp() || hasLocalProxy();

  return (
    <div className="studio-shell">
      {/* Slim Top Utility Bar */}
      <header className="studio-topbar">
        <div className="studio-brand">
          <strong>TV LOCAL</strong>
          <span className="studio-badge-cyan mono">STUDIO DECK</span>
        </div>

        <nav className="studio-nav-tabs">
          <button
            type="button"
            className={studioView === 'epg' ? 'active' : ''}
            onClick={() => setStudioView('epg')}
          >
            Grade EPG
          </button>
          <button
            type="button"
            className={studioView === 'multiview' ? 'active' : ''}
            onClick={() => setStudioView('multiview')}
          >
            Multi-View
          </button>
          <button
            type="button"
            className={studioView === 'vod' ? 'active' : ''}
            onClick={() => {
              store.setSection('vod');
              setStudioView('vod');
            }}
          >
            Filmes
          </button>
          <button
            type="button"
            className={studioView === 'series' ? 'active' : ''}
            onClick={() => {
              store.setSection('series');
              setStudioView('series');
            }}
          >
            Séries
          </button>
        </nav>

        <div className="studio-top-right">
          <form className="studio-zap-form" onSubmit={handleZapSubmit}>
            <Search size={13} />
            <input
              ref={zapInputRef}
              type="text"
              placeholder="Buscar / Nº Zap..."
              value={zapQuery}
              onChange={(e) => setZapQuery(e.target.value)}
            />
            <kbd className="mono">Ctrl+K</kbd>
          </form>
          <span className={`studio-status-chip mono ${proxyActive ? 'on' : ''}`}>
            <span className="dot" /> {proxyActive ? 'PROXY ON' : 'DIRECT'}
          </span>
          <span className="studio-clock mono">
            {new Date(nowTick).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </span>
          <button
            type="button"
            className="studio-icon-btn"
            title="Adicionar fonte / XMLTV"
            onClick={() => onOpenModal('m3u_url')}
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            title="Configurações e Layouts"
            onClick={onOpenSettings}
          >
            <Settings size={15} />
          </button>
        </div>
      </header>

      {store.statusMessage && (
        <div className="studio-toast">
          <span className="mono">{store.statusMessage}</span>
          <button type="button" onClick={() => store.setStatusMessage(null)}>
            FECHAR
          </button>
        </div>
      )}

      {store.channels.length === 0 ? (
        <div className="studio-welcome">
          <div className="welcome-hero">
            <div className="welcome-icon">
              <Tv size={46} />
            </div>
            <h2>Broadcast Command Deck</h2>
            <p>
              Central de controle com trilho numerado, grade EPG horizontal com Auto-Zap e mosaico
              Multi-View 1+3 nativo com arrastar-e-soltar.
            </p>
            <div className="welcome-actions">
              <button type="button" className="btn btn-primary" onClick={store.addDemoPlaylist}>
                <Sparkles size={16} /> Testar com Lista Demo
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => onOpenModal('m3u_url')}>
                <Plus size={16} /> Adicionar M3U / Xtream
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="studio-body">
          {/* Numbered Compact Channel Rail */}
          <aside className="studio-rail">
            <div className="studio-rail-head">
              <span className="mono">
                {studioView === 'multiview' ? 'ARRASTAR P/ TELA' : 'CANAIS AO VIVO'}
              </span>
              <select
                value={railCategory}
                onChange={(e) => setRailCategory(e.target.value)}
                aria-label="Categoria dos canais"
              >
                {liveCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="studio-rail-list">
              {railChannels.slice(0, 120).map((ch, idx) => {
                const isActive = ch.id === store.activeChannel?.id && studioView !== 'multiview';
                return (
                  <button
                    key={ch.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/tvlocal-channel', ch.id);
                    }}
                    className={`studio-rail-row ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      if (studioView === 'multiview') {
                        handleAssignChannelToSlot(selectedSlot, ch);
                      } else {
                        store.playChannel(ch);
                        setStudioView('epg');
                      }
                    }}
                  >
                    {studioView === 'multiview' && (
                      <GripVertical size={12} className="studio-grip" />
                    )}
                    <span className="studio-ch-num mono">{String(idx + 1).padStart(2, '0')}</span>
                    <span className="studio-ch-badge mono">
                      {ch.name.slice(0, 3).toUpperCase()}
                    </span>
                    <span className="truncate studio-ch-name">{ch.name}</span>
                    {isActive && <span className="studio-live-dot" />}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Workspace */}
          <main className="studio-main">
            {studioView === 'epg' && (
              <div className="studio-desk-grid">
                <div className="studio-top-deck">
                  <div className="studio-monitor-card">
                    <div className="studio-monitor-hud mono">
                      <span>
                        {activeChannelIndex >= 0
                          ? `${String(activeChannelIndex + 1).padStart(2, '0')} `
                          : ''}
                        {store.activeChannel ? store.activeChannel.name : 'Sem sinal selecionado'}
                      </span>
                      <div className="studio-hud-tags">
                        {store.activeChannel?.kind === 'live' && (
                          <span className="studio-live-pill">AO VIVO</span>
                        )}
                        <span className="studio-meta-tag">HLS</span>
                        <span className="studio-meta-tag emerald">
                          {proxyActive ? 'PROXY ON' : 'DIRECT'}
                        </span>
                      </div>
                    </div>
                    <VideoPlayer
                      ref={playerRef}
                      channel={store.activeChannel}
                      epg={store.epg}
                      isFavorite={
                        store.activeChannel ? store.favoriteSet.has(store.activeChannel.id) : false
                      }
                      externalPaused={multiStreamOpen}
                      playerSizeMode="normal"
                      videoContentFit={store.videoContentFit}
                      forceLandscapeFullscreen={store.forceLandscapeFullscreen}
                      onToggleFavorite={store.toggleFavorite}
                      onZap={onZap}
                      onCyclePlayerSize={onCyclePlayerSize}
                      onToggleVideoFit={() =>
                        store.setVideoContentFit(
                          store.videoContentFit === 'contain' ? 'cover' : 'contain',
                        )
                      }
                      onOpenMultiStream={() => setStudioView('multiview')}
                    />
                  </div>

                  <aside className="studio-alerts-panel">
                    <div className="studio-panel-head">
                      <span className="mono">FAVORITOS & ALERTAS</span>
                      <span className="mono studio-dim">{store.autoZapReminders.length} ativos</span>
                    </div>

                    <div className="studio-alerts-body">
                      {store.autoZapReminders.length > 0 && (
                        <div className="studio-alerts-group">
                          <div className="studio-sub-label mono">AUTO-ZAP AGENDADOS</div>
                          {store.autoZapReminders.map((r) => (
                            <div key={r.id} className="studio-alert-row armed">
                              <BellRing size={13} />
                              <div className="truncate">
                                <span className="mono">{formatClock(r.start)}</span> •{' '}
                                <strong>{r.channelName}</strong>
                                <div className="truncate muted">{r.programTitle}</div>
                              </div>
                              <button
                                type="button"
                                className="studio-clear-btn"
                                title="Cancelar lembrete"
                                onClick={() => store.removeAutoZapReminder(r.id)}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="studio-alerts-group">
                        <div className="studio-sub-label mono">CANAIS FAVORITOS</div>
                        {store.favoriteChannels.length === 0 ? (
                          <p className="studio-empty-note">
                            Marque canais com ★ para acesso rápido aqui.
                          </p>
                        ) : (
                          store.favoriteChannels.slice(0, 8).map((fav) => {
                            const { current } = getNowAndNextPrograms(store.epg, fav);
                            return (
                              <button
                                key={fav.id}
                                type="button"
                                className="studio-fav-row"
                                onClick={() => store.playChannel(fav)}
                              >
                                <span className="studio-live-dot" />
                                <div className="truncate" style={{ textAlign: 'left' }}>
                                  <strong>{fav.name}</strong>
                                  <div className="truncate muted">
                                    {current ? current.title : fav.group}
                                  </div>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </aside>
                </div>

                {/* Horizontal EPG Timeline Matrix */}
                <section className="studio-epg-matrix">
                  <div className="studio-epg-toolbar">
                    <span className="mono">GRADE EPG HORIZONTAL</span>
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => onOpenModal('epg')}
                    >
                      Importar XMLTV
                    </button>
                  </div>

                  <div className="studio-epg-scroll">
                    <div className="studio-epg-header">
                      <div className="studio-epg-ch-col mono">CANAL</div>
                      <div className="studio-epg-track-col">
                        {timelineWindow.slots.map((t) => (
                          <span key={t} className="mono">
                            {formatClock(t)}
                          </span>
                        ))}
                        <div
                          className="studio-agora-badge mono"
                          style={{ left: `${timelineWindow.nowPct}%` }}
                        >
                          AGORA {formatClock(nowTick)}
                        </div>
                      </div>
                    </div>

                    <div className="studio-epg-rows">
                      {railChannels.slice(0, 32).map((ch, idx) => {
                        const { upcoming } = getNowAndNextPrograms(store.epg, ch);
                        const overlapping = upcoming.filter(
                          (p) => p.stop > timelineWindow.start && p.start < timelineWindow.end,
                        );
                        return (
                          <div key={ch.id} className="studio-epg-row">
                            <button
                              type="button"
                              className={`studio-epg-ch-col ${store.activeChannel?.id === ch.id ? 'active' : ''}`}
                              onClick={() => store.playChannel(ch)}
                            >
                              <span className="studio-ch-num mono">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="truncate">{ch.name}</span>
                            </button>

                            <div className="studio-epg-track-col">
                              <div
                                className="studio-agora-line"
                                style={{ left: `${timelineWindow.nowPct}%` }}
                              />
                              {overlapping.length === 0 ? (
                                <button
                                  type="button"
                                  className="studio-epg-block empty"
                                  style={{ left: '0%', width: '100%' }}
                                  onClick={() => store.playChannel(ch)}
                                >
                                  Transmissão ao vivo • Clique para sintonizar
                                </button>
                              ) : (
                                overlapping.map((prog, pIdx) => {
                                  const clampedStart = Math.max(prog.start, timelineWindow.start);
                                  const clampedStop = Math.min(prog.stop, timelineWindow.end);
                                  const left =
                                    ((clampedStart - timelineWindow.start) / timelineWindow.total) *
                                    100;
                                  const width =
                                    ((clampedStop - clampedStart) / timelineWindow.total) * 100;
                                  const isNow = prog.start <= nowTick && prog.stop > nowTick;
                                  const isFuture = prog.start > nowTick;
                                  const remId = `${ch.id}_${prog.start}`;
                                  const isArmed = reminderIdSet.has(remId);
                                  return (
                                    <div
                                      key={`${prog.start}-${pIdx}`}
                                      className={`studio-epg-block ${isNow ? 'now' : ''} ${isArmed ? 'armed' : ''}`}
                                      style={{ left: `${left}%`, width: `${Math.max(width, 6)}%` }}
                                      onClick={() => store.playChannel(ch)}
                                      role="button"
                                      tabIndex={0}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') store.playChannel(ch);
                                      }}
                                    >
                                      <span className="truncate">{prog.title}</span>
                                      {isFuture && (
                                        <button
                                          type="button"
                                          className={`studio-bell-btn ${isArmed ? 'armed' : ''}`}
                                          title={
                                            isArmed
                                              ? 'Cancelar Auto-Zap'
                                              : 'Agendar Auto-Zap ao iniciar'
                                          }
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            store.toggleAutoZapReminder(ch, prog);
                                          }}
                                        >
                                          {isArmed ? <BellRing size={12} /> : <Bell size={12} />}
                                        </button>
                                      )}
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>
            )}

            {studioView === 'multiview' && (
              <div className="studio-mv-wrapper">
                <div className="studio-mv-toolbar">
                  <div className="studio-mv-modes">
                    {(
                      [
                        ['1x1', '1 Tela'],
                        ['2x1', '2 Telas'],
                        ['1+3', '1+3'],
                        ['2x2', '2×2'],
                      ] as Array<[MosaicMode, string]>
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        className={mosaicMode === mode ? 'active' : ''}
                        onClick={() => {
                          setMosaicMode(mode);
                          const max = mode === '1x1' ? 1 : mode === '2x1' ? 2 : 4;
                          if (activeAudioSlot >= max) setActiveAudioSlot(0);
                          if (selectedSlot >= max) setSelectedSlot(0);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="studio-mv-info mono">
                    <span>
                      ÁUDIO:{' '}
                      <strong className="emerald">
                        {mosaicSlots[activeAudioSlot]?.name ?? 'Nenhum'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        const pool = store.liveChannels;
                        setMosaicSlots([
                          pool[0] ?? null,
                          pool[1] ?? null,
                          pool[2] ?? null,
                          pool[3] ?? null,
                        ]);
                      }}
                    >
                      Preencher Automático
                    </button>
                  </div>
                </div>

                <div className={`studio-mv-grid mode-${mosaicMode.replace('+', '-')}`}>
                  {mosaicSlots.slice(0, visibleMosaicCount).map((ch, idx) => (
                    <StudioStreamTile
                      key={idx}
                      index={idx}
                      channel={ch}
                      hasAudio={activeAudioSlot === idx}
                      isSelected={selectedSlot === idx}
                      onSelect={() => setSelectedSlot(idx)}
                      onActivateAudio={() => setActiveAudioSlot(idx)}
                      onDropChannel={(chId) => {
                        const found = store.channels.find((c) => c.id === chId);
                        if (found) handleAssignChannelToSlot(idx, found);
                      }}
                      onClear={() =>
                        setMosaicSlots((prev) => prev.map((item, i) => (i === idx ? null : item)))
                      }
                    />
                  ))}
                </div>

                <footer className="studio-mv-statusbar mono">
                  <span>
                    {mosaicSlots.slice(0, visibleMosaicCount).filter(Boolean).length} STREAMS ATIVOS
                  </span>
                  <span>•</span>
                  <span>CLIQUE EM QUALQUER TELA P/ ATIVAR ÁUDIO</span>
                  <span>•</span>
                  <span>ARRASTE CANAIS DA ESQUERDA</span>
                </footer>
              </div>
            )}

            {(studioView === 'vod' || studioView === 'series') && (
              <div className="studio-catalog">
                <div className="studio-panel-head">
                  <span className="mono">
                    {studioView === 'vod' ? 'CATÁLOGO DE FILMES (VOD)' : 'CATÁLOGO DE SÉRIES'} •{' '}
                    {filteredCatalog.length} ITENS
                  </span>
                </div>
                <div className="studio-catalog-grid">
                  {filteredCatalog.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="studio-catalog-card"
                      onClick={() => {
                        store.playChannel(item);
                        if (item.url) setStudioView('epg');
                      }}
                    >
                      <div className="studio-catalog-thumb">
                        {item.logo ? (
                          <img src={item.logo} alt={item.name} loading="lazy" />
                        ) : (
                          <span>{item.name.slice(0, 2).toUpperCase()}</span>
                        )}
                        <div className="play-hover">
                          <Play size={18} fill="currentColor" />
                        </div>
                      </div>
                      <strong className="truncate">{item.name}</strong>
                      <small className="truncate mono">{item.group}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
