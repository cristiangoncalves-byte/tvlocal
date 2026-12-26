import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarClock,
  Clock,
  Columns2,
  Expand,
  Moon,
  Palette,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Sun,
  Tv,
} from 'lucide-react';
import { fuzzyFilterChannels, getNowAndNextPrograms, type Channel } from '@tv-local/core';
import { VideoPlayer } from '../VideoPlayer';
import type { LayoutShellProps } from './types';

type BentoTab = 'home' | 'watch' | 'vod' | 'series' | 'guide';
type InspectorTab = 'epg' | 'related' | 'explore';

function formatHour(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function getProgress(start?: number, stop?: number): number {
  if (!start || !stop || stop <= start) return 0;
  return Math.min(100, Math.max(0, ((Date.now() - start) / (stop - start)) * 100));
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function BentoEditorialLayout({
  store,
  playerRef,
  multiStreamOpen,
  onOpenModal,
  onOpenSettings,
  onOpenMultiStream,
  onZap,
  onCyclePlayerSize,
}: LayoutShellProps) {
  const [bentoTab, setBentoTab] = useState<BentoTab>('home');
  const [homeCategory, setHomeCategory] = useState('Todos');
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('epg');
  const [exploreQuery, setExploreQuery] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('Todas');
  const cmdInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        cmdInputRef.current?.focus();
        setCmdOpen(true);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const cmdMatches = useMemo(() => {
    if (!cmdQuery.trim()) return [];
    return fuzzyFilterChannels(store.channels, cmdQuery).items.slice(0, 6);
  }, [store.channels, cmdQuery]);

  const liveCategories = useMemo(() => {
    const groups = new Map<string, number>();
    for (const ch of store.liveChannels) groups.set(ch.group, (groups.get(ch.group) ?? 0) + 1);
    return [
      'Todos',
      ...Array.from(groups.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([g]) => g),
    ];
  }, [store.liveChannels]);

  const filteredLive = useMemo(
    () =>
      homeCategory === 'Todos'
        ? store.liveChannels
        : store.liveChannels.filter((c) => c.group === homeCategory),
    [store.liveChannels, homeCategory],
  );

  const heroChannel = useMemo(() => {
    if (homeCategory === 'Todos' && store.activeChannel?.kind === 'live') {
      return store.activeChannel;
    }
    return filteredLive[0] ?? store.channels[0] ?? null;
  }, [homeCategory, store.activeChannel, filteredLive, store.channels]);

  const heroEpg = heroChannel ? getNowAndNextPrograms(store.epg, heroChannel) : { upcoming: [] };

  const continueItems = useMemo(() => {
    if (store.recentChannels.length > 0) return store.recentChannels.slice(0, 3);
    return [...store.vodChannels.slice(0, 2), ...store.liveChannels.slice(0, 1)].slice(0, 3);
  }, [store.recentChannels, store.vodChannels, store.liveChannels]);

  const favoritesOnAir = useMemo(() => {
    if (store.favoriteChannels.length > 0) return store.favoriteChannels.slice(0, 4);
    return store.liveChannels.slice(1, 5);
  }, [store.favoriteChannels, store.liveChannels]);

  const nightHighlight = useMemo(() => {
    const now = Date.now();
    for (const ch of store.liveChannels.slice(0, 20)) {
      const { next } = getNowAndNextPrograms(store.epg, ch);
      if (next && next.start > now) {
        return { channel: ch, program: next };
      }
    }
    return null;
  }, [store.liveChannels, store.epg]);

  const reminderIdSet = useMemo(
    () => new Set(store.autoZapReminders.map((r) => r.id)),
    [store.autoZapReminders],
  );

  const activeEpg = store.activeChannel
    ? getNowAndNextPrograms(store.epg, store.activeChannel)
    : { upcoming: [] };

  const relatedChannels = useMemo(() => {
    if (!store.activeChannel) return store.liveChannels.slice(0, 10);
    return store.channels
      .filter((c) => c.group === store.activeChannel?.group && c.id !== store.activeChannel?.id)
      .slice(0, 12);
  }, [store.channels, store.activeChannel]);

  const exploreResults = useMemo(
    () => fuzzyFilterChannels(store.channels, exploreQuery).items.slice(0, 30),
    [store.channels, exploreQuery],
  );

  const catalogBase = bentoTab === 'vod' ? store.vodChannels : store.seriesChannels;
  const catalogCats = useMemo(() => {
    const set = new Set<string>();
    for (const item of catalogBase) set.add(item.group);
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [catalogBase]);

  const catalogFiltered = useMemo(() => {
    const base =
      catalogCategory === 'Todas'
        ? catalogBase
        : catalogBase.filter((c) => c.group === catalogCategory);
    return fuzzyFilterChannels(base, cmdQuery).items.slice(0, 180);
  }, [catalogBase, catalogCategory, cmdQuery]);

  const dateLabel = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const handleWatch = (ch: Channel) => {
    store.playChannel(ch);
    if (ch.kind === 'series' && !ch.url) return;
    setBentoTab('watch');
    setCmdOpen(false);
  };

  return (
    <div className="bento-shell">
      {/* Unified Clean Top Navigation Bar */}
      <header className="bento-topbar">
        <div className="bento-topbar-inner">
          <button type="button" className="bento-brand" onClick={() => setBentoTab('home')}>
            <span className="bento-brand-icon">
              <Tv size={18} />
            </span>
            <strong>TV Local</strong>
          </button>

          <nav className="bento-nav-tabs" aria-label="Navegação Editorial Bento">
            {(
              [
                ['home', 'Início'],
                ['watch', 'Ao Vivo'],
                ['vod', 'Filmes'],
                ['series', 'Séries'],
                ['guide', 'Guia'],
              ] as Array<[BentoTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={bentoTab === id ? 'active' : ''}
                onClick={() => {
                  setBentoTab(id);
                  setCatalogCategory('Todas');
                }}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="bento-cmd-wrap">
            <div className="bento-cmd-box">
              <Search size={15} />
              <input
                ref={cmdInputRef}
                type="text"
                placeholder="Buscar canais, filmes ou comandos..."
                value={cmdQuery}
                onFocus={() => setCmdOpen(true)}
                onBlur={() => window.setTimeout(() => setCmdOpen(false), 180)}
                onChange={(e) => {
                  setCmdQuery(e.target.value);
                  setCmdOpen(true);
                }}
              />
              <kbd>Ctrl+K</kbd>
            </div>
            {cmdOpen && (
              <div className="bento-cmd-dropdown">
                {cmdMatches.length > 0 && (
                  <div className="bento-cmd-group">
                    <span className="bento-cmd-label">Resultados</span>
                    {cmdMatches.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        className="bento-cmd-item"
                        onMouseDown={() => handleWatch(ch)}
                      >
                        <Play size={13} />
                        <span className="truncate">{ch.name}</span>
                        <small className="truncate">{ch.group}</small>
                      </button>
                    ))}
                  </div>
                )}
                <div className="bento-cmd-group">
                  <span className="bento-cmd-label">Ações Rápidas</span>
                  <button
                    type="button"
                    className="bento-cmd-item"
                    onMouseDown={onOpenMultiStream}
                  >
                    <Columns2 size={13} /> <span>Abrir Multi-Tela (2 / 4 telas)</span>
                  </button>
                  <button
                    type="button"
                    className="bento-cmd-item"
                    onMouseDown={() => store.setBentoDarkMode(!store.bentoDarkMode)}
                  >
                    {store.bentoDarkMode ? <Sun size={13} /> : <Moon size={13} />}
                    <span>Alternar modo {store.bentoDarkMode ? 'Claro' : 'Escuro'}</span>
                  </button>
                  <button
                    type="button"
                    className="bento-cmd-item"
                    onMouseDown={onOpenSettings}
                  >
                    <Settings size={13} /> <span>Configurações e Layouts</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bento-top-actions">
            <button
              type="button"
              className="bento-icon-pill"
              title={store.bentoDarkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
              onClick={() => store.setBentoDarkMode(!store.bentoDarkMode)}
            >
              {store.bentoDarkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              className="bento-icon-pill"
              title="Configurações e Layouts"
              onClick={onOpenSettings}
            >
              <Settings size={16} />
            </button>
            <button
              type="button"
              className="bento-coral-btn"
              onClick={() => onOpenModal('m3u_url')}
            >
              <Plus size={15} /> Fonte
            </button>
          </div>
        </div>
      </header>

      <main className="bento-main">
        {store.statusMessage && (
          <div className="bento-toast">
            <span>{store.statusMessage}</span>
            <button type="button" onClick={() => store.setStatusMessage(null)}>
              Fechar
            </button>
          </div>
        )}

        {store.channels.length === 0 ? (
          <div className="bento-card bento-welcome">
            <div className="bento-welcome-icon">
              <Tv size={42} />
            </div>
            <h2>Bem-vindo ao Editorial Bento</h2>
            <p>
              Importe sua playlist M3U/M3U8, conecte um servidor Xtream Codes ou carregue a lista
              demo para explorar o hub modular &ldquo;Meu Dia na TV&rdquo;.
            </p>
            <div className="welcome-actions">
              <button
                type="button"
                className="bento-coral-btn"
                onClick={() => {
                  store.addDemoPlaylist();
                  setBentoTab('home');
                }}
              >
                <Sparkles size={16} /> Testar com Lista Demo
              </button>
              <button
                type="button"
                className="bento-soft-btn"
                onClick={() => onOpenModal('m3u_url')}
              >
                <Plus size={16} /> Adicionar M3U / Xtream
              </button>
            </div>
          </div>
        ) : bentoTab === 'home' ? (
          <>
            <div className="bento-greeting">
              <div>
                <h1>{getGreeting()}! Meu Dia na TV</h1>
                <p>
                  {dateLabel} • {store.favoriteChannels.length} favoritos salvos •{' '}
                  {store.liveChannels.length} canais ao vivo
                </p>
              </div>
              <div className="bento-filter-pills">
                {liveCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={homeCategory === cat ? 'active' : ''}
                    onClick={() => setHomeCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="bento-grid">
              {/* Hero Live Now Card */}
              <section className="bento-card bento-hero-card">
                <div className="bento-card-head">
                  <h2>Ao Vivo Agora</h2>
                  <span className="bento-live-pill">
                    <span className="bento-live-dot" /> AO VIVO
                  </span>
                </div>
                {heroChannel && (
                  <>
                    <div
                      className="bento-hero-stage"
                      onClick={() => handleWatch(heroChannel)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') handleWatch(heroChannel);
                      }}
                    >
                      {heroChannel.logo ? (
                        <img src={heroChannel.logo} alt={heroChannel.name} />
                      ) : (
                        <span className="bento-hero-fallback">
                          {heroChannel.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="bento-hero-play">
                        <Play size={26} fill="currentColor" />
                      </div>
                    </div>
                    <div className="bento-hero-footer">
                      <div className="truncate">
                        <strong>
                          {heroChannel.name}
                          {heroEpg.current ? ` • ${heroEpg.current.title}` : ''}
                        </strong>
                        <small>{heroChannel.group}</small>
                        {heroEpg.current && (
                          <div className="bento-progress-track">
                            <div
                              style={{
                                width: `${getProgress(heroEpg.current.start, heroEpg.current.stop)}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="bento-coral-btn"
                        onClick={() => handleWatch(heroChannel)}
                      >
                        <Play size={14} fill="currentColor" /> Assistir agora
                      </button>
                    </div>
                  </>
                )}
              </section>

              {/* Continue Watching Card */}
              <section className="bento-card bento-continue-card">
                <div className="bento-card-head">
                  <h2>Continuar Assistindo</h2>
                </div>
                <div className="bento-continue-list">
                  {continueItems.map((item) => {
                    const { current } = getNowAndNextPrograms(store.epg, item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="bento-continue-row"
                        onClick={() => handleWatch(item)}
                      >
                        <div className="bento-continue-thumb">
                          {item.logo ? (
                            <img src={item.logo} alt={item.name} loading="lazy" />
                          ) : (
                            <span>{item.name.slice(0, 2).toUpperCase()}</span>
                          )}
                          <span className="bento-mini-play">
                            <Play size={12} fill="currentColor" />
                          </span>
                        </div>
                        <div className="bento-continue-meta">
                          <strong className="truncate">{item.name}</strong>
                          <small className="truncate">
                            {current ? current.title : item.group}
                          </small>
                          <div className="bento-progress-track">
                            <div
                              style={{
                                width: `${current ? getProgress(current.start, current.stop) : 45}%`,
                              }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Favorites on Air Card */}
              <section className="bento-card bento-favs-card">
                <div className="bento-card-head">
                  <h2>
                    {store.favoriteChannels.length > 0
                      ? 'Seus Favoritos no Ar'
                      : 'Canais Recomendados'}
                  </h2>
                </div>
                <div className="bento-fav-list">
                  {favoritesOnAir.map((ch) => {
                    const { current } = getNowAndNextPrograms(store.epg, ch);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        className="bento-fav-row"
                        onClick={() => handleWatch(ch)}
                      >
                        <span className="bento-ch-avatar">
                          {ch.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="bento-fav-meta">
                          <strong className="truncate">{ch.name}</strong>
                          <small className="truncate">
                            {current ? current.title : ch.group}
                          </small>
                        </div>
                        <div className="bento-fav-bar">
                          <div className="bento-progress-track">
                            <div
                              style={{
                                width: `${current ? getProgress(current.start, current.stop) : 55}%`,
                              }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Night Highlight Card */}
              <section className="bento-card bento-highlight-card">
                <div className="bento-card-head">
                  <h2>Destaques da Noite</h2>
                </div>
                {nightHighlight ? (
                  <div className="bento-highlight-body">
                    <div className="bento-highlight-banner">
                      <span className="bento-time-pill">
                        {formatHour(nightHighlight.program.start)} • {nightHighlight.channel.name}
                      </span>
                      <strong>{nightHighlight.program.title}</strong>
                      {nightHighlight.program.description && (
                        <p>{nightHighlight.program.description}</p>
                      )}
                    </div>
                    <div className="bento-highlight-actions">
                      <button
                        type="button"
                        className="bento-soft-btn"
                        onClick={() =>
                          store.toggleAutoZapReminder(
                            nightHighlight.channel,
                            nightHighlight.program,
                          )
                        }
                      >
                        {reminderIdSet.has(
                          `${nightHighlight.channel.id}_${nightHighlight.program.start}`,
                        ) ? (
                          <BellRing size={14} />
                        ) : (
                          <Bell size={14} />
                        )}
                        Lembrar
                      </button>
                      <button
                        type="button"
                        className="bento-coral-btn"
                        onClick={() => handleWatch(nightHighlight.channel)}
                      >
                        Ir para canal
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bento-highlight-empty">
                    <p>Importe um guia XMLTV para ver os destaques programados para hoje à noite.</p>
                    <button
                      type="button"
                      className="bento-soft-btn"
                      onClick={() => onOpenModal('epg')}
                    >
                      <CalendarClock size={14} /> Importar XMLTV
                    </button>
                  </div>
                )}
              </section>

              {/* Quick Access Card */}
              <section className="bento-card bento-quick-card">
                <div className="bento-card-head">
                  <h2>Acesso Rápido</h2>
                </div>
                <div className="bento-quick-grid">
                  <button type="button" onClick={onOpenMultiStream}>
                    <Columns2 size={20} />
                    <span>Multi-Tela</span>
                  </button>
                  <button type="button" onClick={() => setBentoTab('guide')}>
                    <CalendarClock size={20} />
                    <span>Guia Completo</span>
                  </button>
                  <button type="button" onClick={() => setBentoTab('watch')}>
                    <Clock size={20} />
                    <span>Assistir Agora</span>
                  </button>
                  <button type="button" onClick={onOpenSettings}>
                    <Palette size={20} />
                    <span>Layouts & Cores</span>
                  </button>
                </div>
              </section>
            </div>
          </>
        ) : bentoTab === 'watch' ? (
          <div className="bento-split-view">
            {/* Left Video Stage */}
            <div className="bento-watch-left">
              <div className="bento-theater-frame">
                <VideoPlayer
                  ref={playerRef}
                  channel={store.activeChannel}
                  epg={store.epg}
                  isFavorite={
                    store.activeChannel ? store.favoriteSet.has(store.activeChannel.id) : false
                  }
                  externalPaused={multiStreamOpen}
                  playerSizeMode={store.playerSizeMode}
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
                  onOpenMultiStream={onOpenMultiStream}
                />
              </div>

              {store.activeChannel && (
                <div className="bento-card bento-watch-bar">
                  <div className="bento-watch-info">
                    <span className="bento-ch-avatar lg">
                      {store.activeChannel.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="truncate">
                      <strong className="truncate">
                        {store.activeChannel.name}
                        {activeEpg.current ? ` — ${activeEpg.current.title}` : ''}
                      </strong>
                      <small>{store.activeChannel.group}</small>
                    </div>
                  </div>
                  <div className="bento-watch-actions">
                    <button
                      type="button"
                      className="bento-soft-btn"
                      onClick={() => store.toggleFavorite(store.activeChannel!.id)}
                    >
                      <Star
                        size={14}
                        fill={
                          store.favoriteSet.has(store.activeChannel.id) ? 'currentColor' : 'none'
                        }
                      />
                      Favoritar
                    </button>
                    <button
                      type="button"
                      className="bento-soft-btn"
                      onClick={onOpenMultiStream}
                    >
                      <Columns2 size={14} /> Multi-Tela
                    </button>
                    <button
                      type="button"
                      className="bento-soft-btn"
                      onClick={onCyclePlayerSize}
                    >
                      <Expand size={14} /> Modo Teatro
                    </button>
                  </div>
                </div>
              )}

              <div className="bento-quick-strip">
                {(store.recentChannels.length > 0 ? store.recentChannels : store.liveChannels)
                  .slice(0, 6)
                  .map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className={`bento-strip-pill ${store.activeChannel?.id === ch.id ? 'active' : ''}`}
                      onClick={() => handleWatch(ch)}
                    >
                      <span className="bento-live-dot" />
                      <span className="truncate">{ch.name}</span>
                    </button>
                  ))}
              </div>
            </div>

            {/* Right Contextual Inspector */}
            <aside className="bento-card bento-inspector">
              <div className="bento-inspector-tabs">
                <button
                  type="button"
                  className={inspectorTab === 'epg' ? 'active' : ''}
                  onClick={() => setInspectorTab('epg')}
                >
                  Programação
                </button>
                <button
                  type="button"
                  className={inspectorTab === 'related' ? 'active' : ''}
                  onClick={() => setInspectorTab('related')}
                >
                  Relacionados
                </button>
                <button
                  type="button"
                  className={inspectorTab === 'explore' ? 'active' : ''}
                  onClick={() => setInspectorTab('explore')}
                >
                  Explorar
                </button>
              </div>

              <div className="bento-inspector-body">
                {inspectorTab === 'epg' ? (
                  activeEpg.upcoming.length === 0 ? (
                    <p className="bento-muted-copy">
                      Sem guia de programação carregado para este canal.
                    </p>
                  ) : (
                    activeEpg.upcoming.slice(0, 8).map((prog, idx) => {
                      const now = Date.now();
                      const isNow = prog.start <= now && prog.stop > now;
                      const isFuture = prog.start > now;
                      const armed =
                        store.activeChannel &&
                        reminderIdSet.has(`${store.activeChannel.id}_${prog.start}`);
                      return (
                        <div
                          key={`${prog.start}-${idx}`}
                          className={`bento-epg-item ${isNow ? 'now' : ''}`}
                        >
                          <div className="bento-epg-top">
                            <span>
                              {isNow && <strong className="bento-agora-pill">AGORA</strong>}{' '}
                              {formatHour(prog.start)} – {formatHour(prog.stop)}
                            </span>
                            {isFuture && store.activeChannel && (
                              <button
                                type="button"
                                className="bento-bell-icon"
                                onClick={() =>
                                  store.toggleAutoZapReminder(store.activeChannel!, prog)
                                }
                              >
                                {armed ? <BellRing size={14} /> : <Bell size={14} />}
                              </button>
                            )}
                          </div>
                          <strong>{prog.title}</strong>
                          {prog.description && <p>{prog.description}</p>}
                          {isNow && (
                            <div className="bento-progress-track">
                              <div style={{ width: `${getProgress(prog.start, prog.stop)}%` }} />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )
                ) : inspectorTab === 'related' ? (
                  <div className="bento-inspector-list">
                    {relatedChannels.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        className="bento-inspector-row"
                        onClick={() => handleWatch(ch)}
                      >
                        <span className="bento-ch-avatar sm">
                          {ch.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="truncate">
                          <strong className="truncate">{ch.name}</strong>
                          <small className="truncate">{ch.group}</small>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="bento-inspector-list">
                    <input
                      type="text"
                      className="bento-inline-search"
                      placeholder="Filtrar canais e filmes..."
                      value={exploreQuery}
                      onChange={(e) => setExploreQuery(e.target.value)}
                    />
                    {exploreResults.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        className="bento-inspector-row"
                        onClick={() => handleWatch(ch)}
                      >
                        <span className="bento-ch-avatar sm">
                          {ch.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="truncate">
                          <strong className="truncate">{ch.name}</strong>
                          <small className="truncate">{ch.group}</small>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="bento-inspector-footer"
                onClick={() => onOpenModal('epg')}
              >
                Importar Guia XMLTV
              </button>
            </aside>
          </div>
        ) : bentoTab === 'guide' ? (
          <div className="bento-card bento-guide-card">
            <div className="bento-card-head">
              <h2>Guia de Programação ao Vivo</h2>
              <button
                type="button"
                className="bento-soft-btn"
                onClick={() => onOpenModal('epg')}
              >
                <CalendarClock size={14} /> Importar XMLTV
              </button>
            </div>
            <div className="bento-guide-list">
              {store.liveChannels.slice(0, 50).map((ch) => {
                const { current, next } = getNowAndNextPrograms(store.epg, ch);
                const armed = next && reminderIdSet.has(`${ch.id}_${next.start}`);
                return (
                  <div key={ch.id} className="bento-guide-row">
                    <button
                      type="button"
                      className="bento-guide-channel"
                      onClick={() => handleWatch(ch)}
                    >
                      <span className="bento-ch-avatar sm">
                        {ch.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="truncate">
                        <strong className="truncate">{ch.name}</strong>
                        <small>{ch.group}</small>
                      </div>
                    </button>
                    <div className="bento-guide-prog">
                      <span className="bento-guide-label">AGORA</span>
                      <strong className="truncate">
                        {current ? current.title : 'Sem programação XMLTV'}
                      </strong>
                    </div>
                    <div className="bento-guide-prog">
                      <span className="bento-guide-label">A SEGUIR</span>
                      <span className="truncate">
                        {next ? `${formatHour(next.start)} • ${next.title}` : '—'}
                      </span>
                    </div>
                    <div className="bento-guide-actions">
                      {next && (
                        <button
                          type="button"
                          className="bento-soft-btn"
                          onClick={() => store.toggleAutoZapReminder(ch, next)}
                        >
                          {armed ? <BellRing size={14} /> : <Bell size={14} />}
                        </button>
                      )}
                      <button
                        type="button"
                        className="bento-coral-btn"
                        onClick={() => handleWatch(ch)}
                      >
                        Assistir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="bento-catalog">
            <div className="bento-greeting">
              <h1>{bentoTab === 'vod' ? 'Filmes' : 'Séries'}</h1>
              <div className="bento-filter-pills">
                {catalogCats.slice(0, 10).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={catalogCategory === cat ? 'active' : ''}
                    onClick={() => setCatalogCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="bento-poster-grid">
              {catalogFiltered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="bento-card bento-poster-card"
                  onClick={() => handleWatch(item)}
                >
                  <div className="bento-poster-thumb">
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
          </div>
        )}
      </main>
    </div>
  );
}
