using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Threading;
using TVLocal.Core.Models;

namespace TVLocal.Wpf;

public partial class CinemaHudOverlay : UserControl
{
    public sealed record CinemaCategoryChip(string Name, string Label, Style ButtonStyle);

    public sealed record CinemaEpgItem(
        string TimeRange,
        string Title,
        Brush CardBg,
        Brush CardBorder,
        Visibility NowBadgeVisibility,
        double ProgressWidth);

    public sealed record CinemaDockItem(
        Channel Channel,
        string Initials,
        string? LogoUrl,
        Brush BorderBrush,
        Thickness BorderThickness,
        FontWeight NameWeight,
        Brush NameBrush,
        Visibility ProgressVisibility,
        double ProgressWidth);

    private static readonly SolidColorBrush AmberBorder = Freeze(new SolidColorBrush(Color.FromRgb(245, 158, 11)));
    private static readonly SolidColorBrush SubtleBorder = Freeze(new SolidColorBrush(Color.FromArgb(46, 255, 255, 255)));
    private static readonly SolidColorBrush ActiveNameBrush = Freeze(new SolidColorBrush(Color.FromRgb(255, 255, 255)));
    private static readonly SolidColorBrush InactiveNameBrush = Freeze(new SolidColorBrush(Color.FromRgb(214, 211, 209)));
    private static readonly SolidColorBrush AmberSoftBg = Freeze(new SolidColorBrush(Color.FromArgb(44, 245, 158, 11)));
    private static readonly SolidColorBrush AmberSoftBorder = Freeze(new SolidColorBrush(Color.FromArgb(140, 245, 158, 11)));
    private static readonly SolidColorBrush GlassItemBg = Freeze(new SolidColorBrush(Color.FromArgb(20, 255, 255, 255)));

    private readonly DispatcherTimer _autoHideTimer = new() { Interval = TimeSpan.FromSeconds(4.5) };
    private bool _hudVisible = true;
    private bool _epgOpen = true;
    private bool _hudPinned;
    private bool _searchExpanded;
    private bool _suppressSearchEvent;
    private bool _suppressVolumeEvent;
    private bool _isDraggingSeek;
    private bool _isUpdatingSeekUi;
    private bool _isIdleMode;

    public bool IsIdleMode
    {
        get => _isIdleMode;
        set
        {
            _isIdleMode = value;
            if (value) ShowHud();
        }
    }

    public event Action<string>? NavRequested;
    public event Action? BackToCatalogRequested;
    public event Action? MultiStreamRequested;
    public event Action? AddSourceRequested;
    public event Action? SettingsRequested;
    public event Action<string>? SearchTextChanged;
    public event Action<string>? CategorySelected;
    public event Action<Channel>? ChannelSelected;
    public event Action<FrameworkElement, Channel>? ChannelContextRequested;
    public event Action? PlayPauseRequested;
    public event Action<int>? ZapRequested;
    public event Action? MuteRequested;
    public event Action<int>? VolumeChanged;
    public event Action? FavoriteRequested;
    public event Action? ReloadRequested;
    public event Action? RecordRequested;
    public event Action? FullscreenRequested;
    public event Action? SyncEpgRequested;
    public event Action? ImportEpgRequested;
    public event Action<long>? SeekRequested;
    public event Action<long>? SeekRelativeRequested;
    public event Action? CycleSpeedRequested;
    public event Action? VideoDoubleClicked;

    public CinemaHudOverlay()
    {
        InitializeComponent();
        _autoHideTimer.Tick += OnAutoHideTick;
        Loaded += (_, _) =>
        {
            if (Resources["LiveDotPulse"] is Storyboard pulse)
            {
                pulse.Begin();
            }
            ShowHud();
        };
        Unloaded += (_, _) => _autoHideTimer.Stop();
    }

    private static SolidColorBrush Freeze(SolidColorBrush b)
    {
        if (b.CanFreeze) b.Freeze();
        return b;
    }

    public void UpdateActiveTab(string section, bool showBackToCatalog)
    {
        var active = (Style)FindResource("CinemaActivePillButton");
        var normal = (Style)FindResource("CinemaPillButton");
        NavLiveBtn.Style = section is "Live" or "Favorites" or "Recents" ? active : normal;
        NavVodBtn.Style = section == "Vod" ? active : normal;
        NavSeriesBtn.Style = section == "Series" ? active : normal;
        BackCatalogBtn.Visibility = showBackToCatalog ? Visibility.Visible : Visibility.Collapsed;
    }

    public void UpdateChannelState(Channel? channel, NowAndNextPrograms? guide, bool isFavorite, string? customStatus = null)
    {
        if (channel is null)
        {
            LiveStatusLabel.Text = "PRONTO";
            LiveGroupText.Text = "Cinema Ambient";
            LiveTitleText.Text = "Escolha um canal";
            LiveSubtitleText.Text = "Clique em qualquer miniatura no dock inferior para assistir";
            LiveProgressFill.Width = 0;
            HudFavBtn.Content = "☆";
            HudFavBtn.Foreground = ActiveNameBrush;
            UpdateEpg(null, null);
            return;
        }

        LiveStatusLabel.Text = channel.Kind == StreamKind.Live
            ? "AO VIVO"
            : channel.Kind == StreamKind.Series ? "SÉRIE" : "FILME";
        LiveGroupText.Text = string.IsNullOrWhiteSpace(channel.Group) ? "Geral" : channel.Group;
        LiveTitleText.Text = channel.Name;

        if (!string.IsNullOrWhiteSpace(customStatus))
        {
            LiveSubtitleText.Text = customStatus;
        }
        else if (guide?.Current is not null)
        {
            var p = guide.Current;
            LiveSubtitleText.Text = $"{p.Start.ToLocalTime():HH:mm} – {p.Stop.ToLocalTime():HH:mm} • {p.Title}";
        }
        else
        {
            LiveSubtitleText.Text = channel.Kind == StreamKind.Live
                ? "Transmissão ao vivo em tela cheia"
                : "Reproduzindo em modo cinema";
        }

        double progressPct = 0;
        if (guide?.Current is not null && guide.Current.Stop > guide.Current.Start)
        {
            var total = (guide.Current.Stop - guide.Current.Start).TotalSeconds;
            var elapsed = (DateTimeOffset.UtcNow - guide.Current.Start).TotalSeconds;
            progressPct = Math.Clamp(elapsed / total, 0, 1);
        }
        LiveProgressFill.Width = 282 * progressPct;

        HudFavBtn.Content = isFavorite ? "★" : "☆";
        HudFavBtn.Foreground = isFavorite ? AmberBorder : ActiveNameBrush;

        UpdateEpg(channel, guide);
    }

    public void UpdateEpg(Channel? channel, NowAndNextPrograms? guide)
    {
        if (channel is null || guide is null || guide.Upcoming.Count == 0)
        {
            CinemaEpgList.ItemsSource = null;
            HudEpgEmptyText.Text = channel is null
                ? "Selecione um canal para visualizar a programação."
                : $"Sem guia EPG para {channel.Name}. Clique em XMLTV ou 🔄 para importar.";
            HudEpgEmptyText.Visibility = Visibility.Visible;
            return;
        }

        var now = DateTimeOffset.UtcNow;
        var items = guide.Upcoming.Take(8).Select(p =>
        {
            var isNow = p.Start <= now && p.Stop > now;
            double pct = 0;
            if (isNow && p.Stop > p.Start)
            {
                pct = Math.Clamp((now - p.Start).TotalSeconds / (p.Stop - p.Start).TotalSeconds, 0, 1);
            }
            return new CinemaEpgItem(
                TimeRange: $"{p.Start.ToLocalTime():HH:mm} – {p.Stop.ToLocalTime():HH:mm}",
                Title: p.Title,
                CardBg: isNow ? AmberSoftBg : GlassItemBg,
                CardBorder: isNow ? AmberSoftBorder : Brushes.Transparent,
                NowBadgeVisibility: isNow ? Visibility.Visible : Visibility.Collapsed,
                ProgressWidth: 246 * pct);
        }).ToList();

        CinemaEpgList.ItemsSource = items;
        HudEpgEmptyText.Visibility = Visibility.Collapsed;
    }

    public void UpdateCategories(IEnumerable<string> categories, string selectedCategory)
    {
        var active = (Style)FindResource("CinemaActivePillButton");
        var normal = (Style)FindResource("CinemaPillButton");
        DockCategoriesList.ItemsSource = categories.Take(16).Select(cat =>
            new CinemaCategoryChip(
                cat,
                cat == "Favoritos" ? "★ Favoritos" : cat == "Recentes" ? "⏱ Recentes" : cat,
                cat == selectedCategory ? active : normal)).ToList();
    }

    public void UpdateDock(IEnumerable<Channel> channels, string? activeChannelId, Func<Channel, NowAndNextPrograms> getGuide)
    {
        var now = DateTimeOffset.UtcNow;
        CinemaDockList.ItemsSource = channels.Take(60).Select(c =>
        {
            var isActive = c.Id == activeChannelId;
            var guide = getGuide(c);
            double pct = 0;
            var hasBar = false;
            if (guide.Current is not null && guide.Current.Stop > guide.Current.Start)
            {
                hasBar = true;
                pct = Math.Clamp((now - guide.Current.Start).TotalSeconds / (guide.Current.Stop - guide.Current.Start).TotalSeconds, 0, 1);
            }
            var initials = c.Name.Length >= 2 ? c.Name[..2].ToUpperInvariant() : c.Name.ToUpperInvariant();
            return new CinemaDockItem(
                c,
                initials,
                string.IsNullOrWhiteSpace(c.Logo) ? null : c.Logo,
                isActive ? AmberBorder : SubtleBorder,
                new Thickness(isActive ? 2 : 1),
                isActive ? FontWeights.Bold : FontWeights.Medium,
                isActive ? ActiveNameBrush : InactiveNameBrush,
                hasBar ? Visibility.Visible : Visibility.Collapsed,
                150 * pct);
        }).ToList();
    }

    public void UpdatePlaybackState(bool isPlaying, bool isMuted, int volume, bool isRecording, string speedText, bool isFullscreen)
    {
        HudPlayPauseBtn.Content = isPlaying ? "⏸" : "▶";
        HudMuteBtn.Content = isMuted ? "🔇" : "🔊";
        _suppressVolumeEvent = true;
        HudVolumeSlider.Value = Math.Clamp(volume, 0, 100);
        _suppressVolumeEvent = false;
        HudRecordBtn.Content = isRecording ? "⏹ REC" : "⏺";
        HudRecordBtn.Background = isRecording
            ? new SolidColorBrush(Color.FromRgb(220, 38, 38))
            : new SolidColorBrush(Color.FromArgb(34, 255, 255, 255));
        HudSpeedBtn.Content = speedText;
        HudFullscreenBtn.Content = isFullscreen ? "✕" : "⛶";
    }

    public void UpdateTimeline(bool seekable, long currentMs, long lengthMs)
    {
        VodSeekPanel.Visibility = seekable ? Visibility.Visible : Visibility.Collapsed;
        LiveProgressHost.Visibility = seekable ? Visibility.Collapsed : Visibility.Visible;
        if (!seekable || _isDraggingSeek) return;

        _isUpdatingSeekUi = true;
        VodSeekSlider.Maximum = Math.Max(100, lengthMs);
        VodSeekSlider.Value = Math.Clamp(currentMs, 0, VodSeekSlider.Maximum);
        VodCurrentTime.Text = FormatTimeMs(currentMs);
        VodTotalTime.Text = FormatTimeMs(lengthMs);
        _isUpdatingSeekUi = false;
    }

    public void SetSearchTextSilent(string query)
    {
        _suppressSearchEvent = true;
        CinemaSearchBox.Text = query;
        _suppressSearchEvent = false;
    }

    public void SetEpgDrawerOpen(bool open, bool animate = true)
    {
        _epgOpen = open;
        EpgToggleBtn.BorderBrush = open ? AmberBorder : SubtleBorder;
        EpgToggleBtn.Background = open ? AmberSoftBg : new SolidColorBrush(Color.FromArgb(26, 255, 255, 255));

        if (!animate)
        {
            RightEpgDrawer.Visibility = open ? Visibility.Visible : Visibility.Collapsed;
            RightEpgDrawer.Opacity = open ? 1 : 0;
            EpgDrawerShift.X = open ? 0 : 28;
            return;
        }

        var ease = new CubicEase { EasingMode = EasingMode.EaseOut };
        if (open)
        {
            RightEpgDrawer.Visibility = Visibility.Visible;
            RightEpgDrawer.BeginAnimation(OpacityProperty, new DoubleAnimation(RightEpgDrawer.Opacity, 1, TimeSpan.FromMilliseconds(220)) { EasingFunction = ease });
            EpgDrawerShift.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(26, 0, TimeSpan.FromMilliseconds(240)) { EasingFunction = ease });
        }
        else
        {
            var fadeOut = new DoubleAnimation(RightEpgDrawer.Opacity, 0, TimeSpan.FromMilliseconds(200)) { EasingFunction = ease };
            fadeOut.Completed += (_, _) =>
            {
                if (!_epgOpen) RightEpgDrawer.Visibility = Visibility.Collapsed;
            };
            RightEpgDrawer.BeginAnimation(OpacityProperty, fadeOut);
            EpgDrawerShift.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(EpgDrawerShift.X, 26, TimeSpan.FromMilliseconds(200)) { EasingFunction = ease });
        }
    }

    public void ToggleEpgDrawer() => SetEpgDrawerOpen(!_epgOpen, animate: true);

    public void ToggleSearch()
    {
        _searchExpanded = !_searchExpanded;
        var ease = new CubicEase { EasingMode = EasingMode.EaseOut };
        SearchHost.BeginAnimation(WidthProperty, new DoubleAnimation(_searchExpanded ? 190 : 0, TimeSpan.FromMilliseconds(200)) { EasingFunction = ease });
        if (_searchExpanded)
        {
            ShowHud();
            Dispatcher.BeginInvoke(() => CinemaSearchBox.Focus(), DispatcherPriority.Input);
        }
        else if (!string.IsNullOrEmpty(CinemaSearchBox.Text))
        {
            CinemaSearchBox.Text = string.Empty;
        }
    }

    public void ShowHud()
    {
        _autoHideTimer.Stop();
        if (!_hudVisible || HudRoot.Opacity < 0.99)
        {
            _hudVisible = true;
            HudRoot.IsHitTestVisible = true;
            var ease = new CubicEase { EasingMode = EasingMode.EaseOut };
            HudRoot.BeginAnimation(OpacityProperty, new DoubleAnimation(HudRoot.Opacity, 1, TimeSpan.FromMilliseconds(200)) { EasingFunction = ease });
            TopBarShift.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(-10, 0, TimeSpan.FromMilliseconds(220)) { EasingFunction = ease });
            LeftChipShift.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(-14, 0, TimeSpan.FromMilliseconds(220)) { EasingFunction = ease });
            DockShift.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(14, 0, TimeSpan.FromMilliseconds(220)) { EasingFunction = ease });
        }
        if (!_isIdleMode && !_hudPinned)
        {
            _autoHideTimer.Start();
        }
    }

    public void HideHud()
    {
        if (_isIdleMode || _hudPinned) return;
        _autoHideTimer.Stop();
        _hudVisible = false;
        var ease = new CubicEase { EasingMode = EasingMode.EaseInOut };
        var fade = new DoubleAnimation(HudRoot.Opacity, 0, TimeSpan.FromMilliseconds(320)) { EasingFunction = ease };
        fade.Completed += (_, _) =>
        {
            if (!_hudVisible) HudRoot.IsHitTestVisible = false;
        };
        HudRoot.BeginAnimation(OpacityProperty, fade);
    }

    private void OnAutoHideTick(object? sender, EventArgs e)
    {
        if (_isIdleMode || _hudPinned || _searchExpanded ||
            TopPillBar.IsMouseOver || LeftLiveChip.IsMouseOver ||
            RightEpgDrawer.IsMouseOver || BottomDock.IsMouseOver ||
            CinemaSearchBox.IsKeyboardFocusWithin)
        {
            return;
        }
        HideHud();
    }

    private void OnOverlayMouseMove(object sender, MouseEventArgs e)
    {
        ShowHud();
    }

    private void OnBackgroundMouseDown(object sender, MouseButtonEventArgs e)
    {
        if (!ReferenceEquals(e.OriginalSource, OverlaySurface)) return;
        if (e.ClickCount == 2)
        {
            VideoDoubleClicked?.Invoke();
            e.Handled = true;
            return;
        }
        if (_hudVisible && !_isIdleMode && !_hudPinned) HideHud();
        else ShowHud();
    }

    private static string FormatTimeMs(long ms)
    {
        if (ms <= 0) return "00:00";
        var ts = TimeSpan.FromMilliseconds(ms);
        return ts.TotalHours >= 1 ? ts.ToString(@"hh\:mm\:ss") : ts.ToString(@"mm\:ss");
    }

    // Event handlers
    private void OnBrandClick(object sender, RoutedEventArgs e) => NavRequested?.Invoke("Live");
    private void OnBackToCatalogClick(object sender, RoutedEventArgs e) => BackToCatalogRequested?.Invoke();
    private void OnNavClick(object sender, RoutedEventArgs e)
    {
        if (sender is Button btn && btn.Tag is string tag) NavRequested?.Invoke(tag);
    }
    private void OnMultiStreamClick(object sender, RoutedEventArgs e) => MultiStreamRequested?.Invoke();
    private void OnToggleSearchClick(object sender, RoutedEventArgs e) => ToggleSearch();
    private void OnToggleEpgClick(object sender, RoutedEventArgs e) => ToggleEpgDrawer();
    private void OnCloseEpgClick(object sender, RoutedEventArgs e) => SetEpgDrawerOpen(false, animate: true);
    private void OnTogglePinHudClick(object sender, RoutedEventArgs e)
    {
        _hudPinned = !_hudPinned;
        PinHudBtn.BorderBrush = _hudPinned ? AmberBorder : SubtleBorder;
        PinHudBtn.Background = _hudPinned ? AmberSoftBg : new SolidColorBrush(Color.FromArgb(26, 255, 255, 255));
        if (_hudPinned) ShowHud();
        else _autoHideTimer.Start();
    }
    private void OnAddSourceClick(object sender, RoutedEventArgs e) => AddSourceRequested?.Invoke();
    private void OnSettingsClick(object sender, RoutedEventArgs e) => SettingsRequested?.Invoke();
    private void OnSearchChanged(object sender, TextChangedEventArgs e)
    {
        if (_suppressSearchEvent) return;
        ShowHud();
        SearchTextChanged?.Invoke(CinemaSearchBox.Text.Trim());
    }
    private void OnSearchKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Escape)
        {
            CinemaSearchBox.Text = string.Empty;
            if (_searchExpanded) ToggleSearch();
            e.Handled = true;
        }
    }
    private void OnCategoryChipClick(object sender, RoutedEventArgs e)
    {
        if (sender is Button btn && btn.Tag is string cat) CategorySelected?.Invoke(cat);
    }
    private void OnDockCardClick(object sender, MouseButtonEventArgs e)
    {
        if (sender is FrameworkElement el && el.Tag is Channel ch)
        {
            ShowHud();
            ChannelSelected?.Invoke(ch);
            e.Handled = true;
        }
    }
    private void OnDockCardRightClick(object sender, MouseButtonEventArgs e)
    {
        if (sender is FrameworkElement el && el.Tag is Channel ch)
        {
            ChannelContextRequested?.Invoke(el, ch);
            e.Handled = true;
        }
    }
    private void OnDockScrollLeftClick(object sender, RoutedEventArgs e) =>
        DockScrollViewer.ScrollToHorizontalOffset(Math.Max(0, DockScrollViewer.HorizontalOffset - 320));
    private void OnDockScrollRightClick(object sender, RoutedEventArgs e) =>
        DockScrollViewer.ScrollToHorizontalOffset(DockScrollViewer.HorizontalOffset + 320);
    private void OnHorizontalWheel(object sender, MouseWheelEventArgs e)
    {
        if (sender is ScrollViewer sv)
        {
            sv.ScrollToHorizontalOffset(sv.HorizontalOffset - e.Delta);
            e.Handled = true;
        }
    }
    private void OnPlayPauseClick(object sender, RoutedEventArgs e) => PlayPauseRequested?.Invoke();
    private void OnPrevClick(object sender, RoutedEventArgs e) => ZapRequested?.Invoke(-1);
    private void OnNextClick(object sender, RoutedEventArgs e) => ZapRequested?.Invoke(1);
    private void OnMuteClick(object sender, RoutedEventArgs e) => MuteRequested?.Invoke();
    private void OnVolumeSliderChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
    {
        if (_suppressVolumeEvent) return;
        VolumeChanged?.Invoke((int)e.NewValue);
    }
    private void OnFavoriteClick(object sender, RoutedEventArgs e) => FavoriteRequested?.Invoke();
    private void OnReloadClick(object sender, RoutedEventArgs e) => ReloadRequested?.Invoke();
    private void OnRecordClick(object sender, RoutedEventArgs e) => RecordRequested?.Invoke();
    private void OnFullscreenClick(object sender, RoutedEventArgs e) => FullscreenRequested?.Invoke();
    private void OnSyncEpgClick(object sender, RoutedEventArgs e) => SyncEpgRequested?.Invoke();
    private void OnImportEpgClick(object sender, RoutedEventArgs e) => ImportEpgRequested?.Invoke();
    private void OnSeekBackClick(object sender, RoutedEventArgs e) => SeekRelativeRequested?.Invoke(-10_000);
    private void OnSeekFwdClick(object sender, RoutedEventArgs e) => SeekRelativeRequested?.Invoke(10_000);
    private void OnCycleSpeedClick(object sender, RoutedEventArgs e) => CycleSpeedRequested?.Invoke();
    private void OnVodSeekMouseDown(object sender, MouseButtonEventArgs e) => _isDraggingSeek = true;
    private void OnVodSeekMouseUp(object sender, MouseButtonEventArgs e)
    {
        _isDraggingSeek = false;
        SeekRequested?.Invoke((long)VodSeekSlider.Value);
    }
    private void OnVodSeekValueChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
    {
        if (_isUpdatingSeekUi) return;
        VodCurrentTime.Text = FormatTimeMs((long)e.NewValue);
        if (!_isDraggingSeek) SeekRequested?.Invoke((long)e.NewValue);
    }
}
