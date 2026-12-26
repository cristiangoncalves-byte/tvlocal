import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Columns2,
  Maximize2,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Tv,
  X,
} from 'lucide-react';
import { fuzzyFilterChannels, getNowAndNextPrograms, type Channel } from '@tv-local/core';
import { VideoPlayer } from '../VideoPlayer';
import type { NavSection } from '../../hooks/useIptvStore';
import type { LayoutShellProps } from './types';

function formatHour(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function getProgress(start?: number, stop?: number): number {
  if (!start || !stop || stop <= start) return 0;
  return Math.min(100, Math.max(0, ((Date.now() - start) / (stop - start)) * 100));
}

export function CinemaAmbientLayout({
  store,
  playerRef,
  multiStreamOpen,
  onOpenModal,
  onOpenSettings,
  onOpenMultiStream,
  onZap,
  onCyclePlayerSize,
}: LayoutShellProps) {
  const [epgDrawerOpen, setEpgDrawerOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [watchingVod, setWatchingVod] = useState(false);
  const [pipHidden, setPipHidden] = useState(false);
  const [liveCategory, setLiveCategory] = useState('Todas');
  const [dockQuery, setDockQuery] = useState('');
  const idleTimerRef = useRef<number | null>(null);

  const isCatalogView = store.section !== 'live' && !watchingVod;
  const hasChannels = store.channels.length > 0;
  const showPip = hasChannels && isCatalogView && Boolean(store.activeChannel) && !pipHidden;

  useEffect(() => {
    if (store.section === 'live') {
      setWatchingVod(false);
      setPipHidden(false);
    }
  }, [store.section]);

  useEffect(() => {
    if (isCatalogView) {
      setHudVisible(true);
      return;
    }
    const showAndSchedule = () => {
      setHudVisible(true);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => {
        if (!searchOpen) setHudVisible(false);
      }, 4500);
    };
    showAndSchedule();
    window.addEventListener('mousemove', showAndSchedule);
    window.addEventListener('keydown', showAndSchedule);
    return () => {
      window.removeEventListener('mousemove', showAndSchedule);
      window.removeEventListener('keydown', showAndSchedule);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [isCatalogView, searchOpen]);

  const liveCategories = useMemo(() => {
    const groups = new Set<string>();
    for (const ch of store.liveChannels) groups.add(ch.group);
    return ['Todas', ...Array.from(groups).sort((a, b) => a.localeCompare(b))];
  }, [store.liveChannels]);

  const dockChannels = useMemo(() => {
    const byCat =
      liveCategory === 'Todas'
        ? store.liveChannels
        : store.liveChannels.filter((c) => c.group === liveCategory);
    return fuzzyFilterChannels(byCat, dockQuery).items.slice(0, 60);
  }, [store.liveChannels, liveCategory, dockQuery]);

  const heroItem = useMemo(() => {
    return (
      store.filteredChannels.find((c) => Boolean(c.logo)) ??
      store.filteredChannels[0] ??
      null
    );
  }, [store.filteredChannels]);

  const catalogShelves = useMemo(() => {
    if (!isCatalogView) return [];
    const groups = new Map<string, Channel[]>();
    for (const ch of store.filteredChannels) {
      const list = groups.get(ch.group);
      if (list) list.push(ch);
      else groups.set(ch.group, [ch]);
    }
    return Array.from(groups.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 8)
      .map(([group, items]) => ({ group, items: items.slice(0, 14) }));
  }, [isCatalogView, store.filteredChannels]);

  const activeEpg = store.activeChannel
    ? getNowAndNextPrograms(store.epg, store.activeChannel)
    : { upcoming: [] };

  const handleNav = (next: NavSection) => {
    store.setSection(next);
    setWatchingVod(false);
  };

  const handlePlayCatalogItem = (item: Channel) => {
    store.playChannel(item);
    if (item.kind === 'series' && !item.url) return;
    if (item.kind === 'live') {
      store.setSection('live');
      setWatchingVod(false);
    } else {
      setWatchingVod(true);
    }
    setPipHidden(false);
  };

  return (
    <div className={`cinema-shell ${isCatalogView ? 'is-catalog' : 'is-live'} ${hudVisible ? 'hud-on' : 'hud-off'}`}>
      <div className="cinema-ambient-glow" aria-hidden="true" />

      {/* Top Floating Pill Bar */}
      <header className="cinema-topbar">
        <div className="cinema-pill-nav">
          <button
            type="button"
            className="cinema-brand"
            onClick={() => handleNav('live')}
          >
            <span className="cinema-brand-dot">
              <Play size={12} fill="currentColor" />
            </span>
            <strong>TV Local</strong>
          </button>

          <nav className="cinema-nav-tabs" aria-label="Navegação Cinema">
            {(
              [
                ['live', 'Ao Vivo'],
                ['vod', 'Filmes'],
                ['series', 'Séries'],
                ['favorites', 'Favoritos'],
              ] as Array<[NavSection, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`cinema-nav-btn ${store.section === id ? 'active' : ''}`}
                onClick={() => handleNav(id)}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className="cinema-nav-btn"
              onClick={onOpenMultiStream}
            >
              <Columns2 size={14} /> Multi-Tela
            </button>
          </nav>

          <div className="cinema-top-actions">
            {searchOpen && (
              <input
                type="text"
                className="cinema-search-input"
                placeholder="Buscar canal ou filme..."
                value={isCatalogView ? store.searchQuery : dockQuery}
                onChange={(e) => {
                  if (isCatalogView) store.setSearchQuery(e.target.value);
                  else setDockQuery(e.target.value);
                }}
                autoFocus
              />
            )}
            <button
              type="button"
              className={`cinema-icon-btn ${searchOpen ? 'active' : ''}`}
              title="Buscar"
              onClick={() => setSearchOpen((v) => !v)}
            >
              <Search size={16} />
            </button>
            {!isCatalogView && (
              <button
                type="button"
                className={`cinema-icon-btn ${epgDrawerOpen ? 'active' : ''}`}
                title="Mostrar / Ocultar Guia EPG"
                onClick={() => setEpgDrawerOpen((v) => !v)}
              >
                <CalendarClock size={16} />
              </button>
            )}
            <button
              type="button"
              className="cinema-icon-btn"
              title="Adicionar lista / EPG"
              onClick={() => onOpenModal('m3u_url')}
            >
              <Plus size={16} />
            </button>
            <button
              type="button"
              className="cinema-icon-btn"
              title="Configurações e Layouts"
              onClick={onOpenSettings}
            >
              <Settings size={16} />
            </button>
          </div>
        </div>
      </header>

      {store.statusMessage && (
        <div className="cinema-toast">
          <span>{store.statusMessage}</span>
          <button type="button" onClick={() => store.setStatusMessage(null)}>
            Fechar
          </button>
        </div>
      )}

      {!hasChannels ? (
        <div className="cinema-welcome">
          <div className="welcome-hero">
            <div className="welcome-icon">
              <Tv size={48} />
            </div>
            <h2>Cinema Ambient — TV Local</h2>
            <p>
              Importe sua playlist M3U/M3U8, conecte um servidor Xtream Codes ou carregue os streams
              demo para viver a experiência em tela cheia com vidro fosco e PiP automático.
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
        <>
          {/* Persistent VideoPlayer: full-bleed on Live/VOD watch, floating PiP when browsing catalog */}
          <div
            className={`cinema-video-layer ${showPip ? 'as-pip' : ''} ${isCatalogView && !showPip ? 'is-hidden' : ''}`}
          >
            {showPip && store.activeChannel && (
              <div className="cinema-pip-chrome">
                <span className="cinema-pip-badge">
                  <span className="cinema-live-dot" />
                  {store.activeChannel.kind === 'live' ? 'AO VIVO' : 'TOCANDO'} • {store.activeChannel.name}
                </span>
                <div className="cinema-pip-btns">
                  <button
                    type="button"
                    title="Expandir"
                    onClick={() => {
                      if (store.activeChannel?.kind === 'live') store.setSection('live');
                      else setWatchingVod(true);
                    }}
                  >
                    <Maximize2 size={13} />
                  </button>
                  <button
                    type="button"
                    title="Ocultar PiP"
                    onClick={() => setPipHidden(true)}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            )}

            <VideoPlayer
              ref={playerRef}
              channel={store.activeChannel}
              epg={store.epg}
              isFavorite={store.activeChannel ? store.favoriteSet.has(store.activeChannel.id) : false}
              externalPaused={multiStreamOpen || (isCatalogView && pipHidden)}
              playerSizeMode="expanded"
              videoContentFit={store.videoContentFit}
              forceLandscapeFullscreen={store.forceLandscapeFullscreen}
              onToggleFavorite={store.toggleFavorite}
              onZap={onZap}
              onCyclePlayerSize={onCyclePlayerSize}
              onToggleVideoFit={() =>
                store.setVideoContentFit(store.videoContentFit === 'contain' ? 'cover' : 'contain')
              }
              onOpenMultiStream={onOpenMultiStream}
            />
          </div>

          {/* Back to catalog floating button when watching VOD/Series full-bleed */}
          {watchingVod && (
            <button
              type="button"
              className="cinema-back-pill"
              onClick={() => setWatchingVod(false)}
            >
              <ArrowLeft size={15} /> Voltar ao Catálogo
            </button>
          )}

          {/* Live TV Floating HUD Overlays */}
          {!isCatalogView && !watchingVod && (
            <>
              {store.activeChannel && (
                <div className="cinema-live-chip">
                  <div className="cinema-live-label">
                    <span className="cinema-live-dot" />
                    <span>AO VIVO</span>
                  </div>
                  <strong>{store.activeChannel.name}</strong>
                  <p className="truncate">
                    {activeEpg.current ? activeEpg.current.title : store.activeChannel.group}
                  </p>
                  {activeEpg.current && (
                    <div className="cinema-progress-track">
                      <div
                        className="cinema-progress-fill"
                        style={{
                          width: `${getProgress(activeEpg.current.start, activeEpg.current.stop)}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {epgDrawerOpen && (
                <aside className="cinema-epg-drawer">
                  <div className="cinema-epg-head">
                    <strong>Guia Rápido • EPG</strong>
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => onOpenModal('epg')}
                    >
                      XMLTV
                    </button>
                  </div>
                  <div className="cinema-epg-items">
                    {activeEpg.upcoming.length === 0 ? (
                      <p className="muted" style={{ fontSize: 12.5 }}>
                        Sem programação carregada para este canal. Importe um arquivo ou URL XMLTV.
                      </p>
                    ) : (
                      activeEpg.upcoming.slice(0, 6).map((prog, idx) => {
                        const now = Date.now();
                        const isNow = prog.start <= now && prog.stop > now;
                        return (
                          <div
                            key={`${prog.start}-${idx}`}
                            className={`cinema-epg-card ${isNow ? 'now' : ''}`}
                          >
                            <div className="cinema-epg-time">
                              <span>
                                {formatHour(prog.start)} – {formatHour(prog.stop)}
                              </span>
                              {isNow && <span className="cinema-amber-tag">AGORA</span>}
                            </div>
                            <strong>{prog.title}</strong>
                            {isNow && (
                              <div className="cinema-progress-track">
                                <div
                                  className="cinema-progress-fill"
                                  style={{ width: `${getProgress(prog.start, prog.stop)}%` }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </aside>
              )}

              <div className="cinema-zapping-dock">
                <div className="cinema-dock-cats">
                  {liveCategories.slice(0, 12).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={liveCategory === cat ? 'active' : ''}
                      onClick={() => setLiveCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="cinema-dock-strip">
                  {dockChannels.map((ch) => {
                    const isActive = ch.id === store.activeChannel?.id;
                    const { current } = getNowAndNextPrograms(store.epg, ch);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        className={`cinema-dock-card ${isActive ? 'active' : ''}`}
                        onClick={() => store.playChannel(ch)}
                      >
                        <div className="cinema-dock-thumb">
                          {ch.logo ? (
                            <img src={ch.logo} alt={ch.name} loading="lazy" />
                          ) : (
                            <span>{ch.name.slice(0, 2).toUpperCase()}</span>
                          )}
                          {current && (
                            <div className="cinema-dock-bar">
                              <div
                                style={{ width: `${getProgress(current.start, current.stop)}%` }}
                              />
                            </div>
                          )}
                        </div>
                        <span className="truncate cinema-dock-name">{ch.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Cinema Wall Catalog (VOD, Series, Favorites, Recents) */}
          {isCatalogView && (
            <div className="cinema-catalog">
              {heroItem && (
                <section
                  className="cinema-hero"
                  style={
                    heroItem.logo
                      ? { backgroundImage: `url(${heroItem.logo})` }
                      : undefined
                  }
                >
                  <div className="cinema-hero-scrim" />
                  <div className="cinema-hero-content">
                    <span className="cinema-hero-eyebrow">
                      {heroItem.kind === 'live' ? 'CANAL EM DESTAQUE' : heroItem.kind === 'series' ? 'SÉRIE EM DESTAQUE' : 'FILME EM DESTAQUE'} • {heroItem.group}
                    </span>
                    <h1>{heroItem.name}</h1>
                    {heroItem.plot && <p>{heroItem.plot}</p>}
                    <div className="cinema-hero-actions">
                      <button
                        type="button"
                        className="cinema-cta-primary"
                        onClick={() => handlePlayCatalogItem(heroItem)}
                      >
                        <Play size={16} fill="currentColor" /> Assistir Agora
                      </button>
                      <button
                        type="button"
                        className="cinema-cta-glass"
                        onClick={() => store.toggleFavorite(heroItem.id)}
                      >
                        <Star
                          size={15}
                          fill={store.favoriteSet.has(heroItem.id) ? 'currentColor' : 'none'}
                        />
                        {store.favoriteSet.has(heroItem.id) ? 'Nos Favoritos' : 'Minha Lista'}
                      </button>
                    </div>
                  </div>
                </section>
              )}

              <div className="cinema-catalog-body">
                <div className="cinema-cat-pills">
                  {store.categories.slice(0, 14).map((cat) => (
                    <button
                      key={cat.name}
                      type="button"
                      className={store.selectedCategory === cat.name ? 'active' : ''}
                      onClick={() => store.setSelectedCategory(cat.name)}
                    >
                      {cat.name} ({cat.count})
                    </button>
                  ))}
                </div>

                {store.recentChannels.length > 0 && store.selectedCategory === 'Todas' && !store.searchQuery && (
                  <section className="cinema-rail">
                    <h3>Continuar Assistindo</h3>
                    <div className="cinema-rail-row">
                      {store.recentChannels.slice(0, 10).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="cinema-poster-card"
                          onClick={() => handlePlayCatalogItem(item)}
                        >
                          <div className="cinema-poster-media">
                            {item.logo ? (
                              <img src={item.logo} alt={item.name} loading="lazy" />
                            ) : (
                              <span>{item.name.slice(0, 2).toUpperCase()}</span>
                            )}
                          </div>
                          <strong className="truncate">{item.name}</strong>
                          <small className="truncate">{item.group}</small>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {store.selectedCategory === 'Todas' && !store.searchQuery && catalogShelves.length > 1 ? (
                  catalogShelves.map((shelf) => (
                    <section key={shelf.group} className="cinema-rail">
                      <h3>{shelf.group}</h3>
                      <div className="cinema-rail-row">
                        {shelf.items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="cinema-poster-card"
                            onClick={() => handlePlayCatalogItem(item)}
                          >
                            <div className="cinema-poster-media">
                              {item.logo ? (
                                <img src={item.logo} alt={item.name} loading="lazy" />
                              ) : (
                                <span>{item.name.slice(0, 2).toUpperCase()}</span>
                              )}
                            </div>
                            <strong className="truncate">{item.name}</strong>
                          </button>
                        ))}
                      </div>
                    </section>
                  ))
                ) : (
                  <section className="cinema-rail">
                    <h3>
                      {store.selectedCategory} ({store.filteredChannels.length})
                    </h3>
                    <div className="cinema-poster-grid">
                      {store.filteredChannels.slice(0, 180).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="cinema-poster-card"
                          onClick={() => handlePlayCatalogItem(item)}
                        >
                          <div className="cinema-poster-media">
                            {item.logo ? (
                              <img src={item.logo} alt={item.name} loading="lazy" />
                            ) : (
                              <span>{item.name.slice(0, 2).toUpperCase()}</span>
                            )}
                          </div>
                          <strong className="truncate">{item.name}</strong>
                          <small className="truncate">{item.group}</small>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
