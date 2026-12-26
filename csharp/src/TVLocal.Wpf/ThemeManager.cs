using System.Windows;
using System.Windows.Media;
using TVLocal.Core.Models;

namespace TVLocal.Wpf;

public sealed record ThemePresetOption(string Key, string Label, AppThemeSettings Theme);

public sealed record LayoutPresetOption(
    AppLayoutMode Mode,
    string Name,
    string Subtitle,
    string Description,
    string BgHex,
    string SurfaceHex,
    string CardHex,
    string AccentHex);

public static class ThemeManager
{
    public static IReadOnlyList<ThemePresetOption> Presets { get; } =
    [
        new("Padrao", "Padrão (Azul Noturno)", AppThemeSettings.Default),
        new("Esmeralda", "Esmeralda (Verde)", new("Esmeralda", "#07110E", "#0C1C17", "#122922", "#10B981")),
        new("Roxo", "Roxo Neon", new("Roxo", "#0C0916", "#140F24", "#1D1635", "#8B5CF6")),
        new("Rubi", "Rubi Escuro", new("Rubi", "#12080B", "#1C0E13", "#29151C", "#EF4444")),
        new("Dourado", "Âmbar Dourado", new("Dourado", "#110D07", "#1B150C", "#281F12", "#F59E0B")),
        new("Grafite", "Grafite Ciano", new("Grafite", "#0C0D10", "#14161B", "#1D2028", "#06B6D4")),
    ];

    public static IReadOnlyList<LayoutPresetOption> LayoutPresets { get; } =
    [
        new(
            AppLayoutMode.Classic,
            "Clássico",
            "Painel lateral padrão",
            "Sidebar fixa, player + EPG lado a lado e grade de canais abaixo.",
            "#080C14",
            "#0F1624",
            "#151E30",
            "#3B82F6"),
        new(
            AppLayoutMode.Cinema,
            "Cinema Ambient",
            "Imersivo / Smart TV",
            "Preto OLED, barra superior em cápsula, âmbar e dock horizontal de zapping.",
            "#050507",
            "#111116",
            "#1C1917",
            "#F59E0B"),
        new(
            AppLayoutMode.Studio,
            "Broadcast Deck",
            "Estúdio & Grade EPG",
            "Grafite industrial, zap numérico, relógio ao vivo e grade EPG horizontal.",
            "#0D1117",
            "#161B22",
            "#1F2630",
            "#10B981"),
        new(
            AppLayoutMode.Bento,
            "Editorial Bento",
            "Modular claro / escuro",
            "Home \"Meu Dia na TV\" em cartões Bento, busca topo e modo claro/escuro.",
            "#F6F4EF",
            "#FFFFFF",
            "#F1EDE4",
            "#EA580C"),
    ];

    public static bool IsLightTheme { get; private set; }
    public static AppLayoutMode CurrentLayoutMode { get; private set; } = AppLayoutMode.Classic;

    public static Brush CurrentBgBrush { get; private set; } = CreateFrozenBrush("#080C14", Color.FromRgb(8, 12, 20));
    public static Brush CurrentElevatedBrush { get; private set; } = CreateFrozenBrush("#0F1624", Color.FromRgb(15, 22, 36));
    public static Brush CurrentCardBrush { get; private set; } = CreateFrozenBrush("#151E30", Color.FromRgb(21, 30, 48));
    public static Brush CurrentHoverBrush { get; private set; } = CreateFrozenBrush("#1D2940", Color.FromRgb(29, 41, 64));
    public static Brush CurrentAccentBrush { get; private set; } = CreateFrozenBrush("#3B82F6", Color.FromRgb(59, 130, 246));
    public static Brush CurrentAccentSoftBrush { get; private set; } = Freeze(new SolidColorBrush(Color.FromArgb(46, 59, 130, 246)));
    public static Brush CurrentAccentTextBrush { get; private set; } = CreateFrozenBrush("#93C5FD", Color.FromRgb(147, 197, 253));
    public static Brush CurrentBorderBrush { get; private set; } = CreateFrozenBrush("#1E293B", Color.FromRgb(30, 41, 59));
    public static Brush CurrentTextBrush { get; private set; } = CreateFrozenBrush("#F1F5F9", Color.FromRgb(241, 245, 249));
    public static Brush CurrentMutedBrush { get; private set; } = CreateFrozenBrush("#94A3B8", Color.FromRgb(148, 163, 184));

    public static bool TryParseColor(string? hex, out Color color)
    {
        color = default;
        if (string.IsNullOrWhiteSpace(hex)) return false;
        var clean = hex.Trim();
        if (!clean.StartsWith('#')) clean = "#" + clean;
        try
        {
            if (ColorConverter.ConvertFromString(clean) is Color parsed)
            {
                color = parsed;
                return true;
            }
        }
        catch
        {
            // Invalid hex
        }
        return false;
    }

    public static void ApplyTheme(AppThemeSettings settings) =>
        ApplyLayoutAndTheme(CurrentLayoutMode, settings, bentoDarkMode: !IsLightTheme && CurrentLayoutMode == AppLayoutMode.Bento);

    public static void ApplyLayoutAndTheme(AppLayoutMode layoutMode, AppThemeSettings customTheme, bool bentoDarkMode)
    {
        CurrentLayoutMode = layoutMode;

        Color bg, surf, card, hover, border, accent, accentHover, accentSoft, accentText, text, muted;
        bool isLight = false;

        switch (layoutMode)
        {
            case AppLayoutMode.Cinema:
                bg = Parse("#050507", Color.FromRgb(5, 5, 7));
                surf = Parse("#111116", Color.FromRgb(17, 17, 22));
                card = Parse("#1C1917", Color.FromRgb(28, 25, 23));
                hover = Parse("#292524", Color.FromRgb(41, 37, 36));
                border = Parse("#2E2A24", Color.FromRgb(46, 42, 36));
                accent = Parse("#F59E0B", Color.FromRgb(245, 158, 11));
                accentHover = Parse("#D97706", Color.FromRgb(217, 119, 6));
                accentSoft = Color.FromArgb(46, accent.R, accent.G, accent.B);
                accentText = Parse("#FCD34D", Color.FromRgb(252, 211, 77));
                text = Parse("#FAFAF9", Color.FromRgb(250, 250, 249));
                muted = Parse("#A8A29E", Color.FromRgb(168, 162, 158));
                break;

            case AppLayoutMode.Studio:
                bg = Parse("#0D1117", Color.FromRgb(13, 17, 23));
                surf = Parse("#161B22", Color.FromRgb(22, 27, 34));
                card = Parse("#1F2630", Color.FromRgb(31, 38, 48));
                hover = Parse("#2A3340", Color.FromRgb(42, 51, 64));
                border = Parse("#262C36", Color.FromRgb(38, 44, 54));
                accent = Parse("#10B981", Color.FromRgb(16, 185, 129));
                accentHover = Parse("#059669", Color.FromRgb(5, 150, 105));
                accentSoft = Color.FromArgb(44, 16, 185, 129);
                accentText = Parse("#22D3EE", Color.FromRgb(34, 211, 238));
                text = Parse("#E6EDF3", Color.FromRgb(230, 237, 243));
                muted = Parse("#8B949E", Color.FromRgb(139, 148, 158));
                break;

            case AppLayoutMode.Bento when !bentoDarkMode:
                isLight = true;
                bg = Parse("#F6F4EF", Color.FromRgb(246, 244, 239));
                surf = Parse("#FFFFFF", Color.FromRgb(255, 255, 255));
                card = Parse("#F1EDE4", Color.FromRgb(241, 237, 228));
                hover = Parse("#E5DFD2", Color.FromRgb(229, 223, 210));
                border = Parse("#DDD6C9", Color.FromRgb(221, 214, 201));
                accent = Parse("#EA580C", Color.FromRgb(234, 88, 12));
                accentHover = Parse("#C2410C", Color.FromRgb(194, 65, 12));
                accentSoft = Color.FromArgb(32, accent.R, accent.G, accent.B);
                accentText = Parse("#C2410C", Color.FromRgb(194, 65, 12));
                text = Parse("#111827", Color.FromRgb(17, 24, 39));
                muted = Parse("#6B7280", Color.FromRgb(107, 114, 128));
                break;

            case AppLayoutMode.Bento:
                bg = Parse("#121110", Color.FromRgb(18, 17, 16));
                surf = Parse("#1C1A18", Color.FromRgb(28, 26, 24));
                card = Parse("#262320", Color.FromRgb(38, 35, 32));
                hover = Parse("#332E2A", Color.FromRgb(51, 46, 42));
                border = Parse("#35302B", Color.FromRgb(53, 48, 43));
                accent = Parse("#F97316", Color.FromRgb(249, 115, 22));
                accentHover = Parse("#EA580C", Color.FromRgb(234, 88, 12));
                accentSoft = Color.FromArgb(44, accent.R, accent.G, accent.B);
                accentText = Parse("#FDBA74", Color.FromRgb(253, 186, 116));
                text = Parse("#FAFAF9", Color.FromRgb(250, 250, 249));
                muted = Parse("#A8A29E", Color.FromRgb(168, 162, 158));
                break;

            default:
                bg = Parse(customTheme.BackgroundHex, Color.FromRgb(8, 12, 20));
                surf = Parse(customTheme.SurfaceHex, Color.FromRgb(15, 22, 36));
                card = Parse(customTheme.CardHex, Color.FromRgb(21, 30, 48));
                accent = Parse(customTheme.AccentHex, Color.FromRgb(59, 130, 246));
                hover = ShiftLightness(card, 14);
                accentHover = ShiftLightness(accent, -18);
                border = ShiftLightness(card, 18);
                accentSoft = Color.FromArgb(46, accent.R, accent.G, accent.B);
                accentText = Blend(accent, Colors.White, 0.45);
                text = Color.FromRgb(241, 245, 249);
                muted = Color.FromRgb(148, 163, 184);
                break;
        }

        IsLightTheme = isLight;
        CurrentBgBrush = Freeze(new SolidColorBrush(bg));
        CurrentElevatedBrush = Freeze(new SolidColorBrush(surf));
        CurrentCardBrush = Freeze(new SolidColorBrush(card));
        CurrentHoverBrush = Freeze(new SolidColorBrush(hover));
        CurrentAccentBrush = Freeze(new SolidColorBrush(accent));
        CurrentAccentSoftBrush = Freeze(new SolidColorBrush(accentSoft));
        CurrentAccentTextBrush = Freeze(new SolidColorBrush(accentText));
        CurrentBorderBrush = Freeze(new SolidColorBrush(border));
        CurrentTextBrush = Freeze(new SolidColorBrush(text));
        CurrentMutedBrush = Freeze(new SolidColorBrush(muted));

        var res = Application.Current?.Resources;
        if (res is null) return;

        res["BgBrush"] = CurrentBgBrush;
        res["ElevatedBrush"] = CurrentElevatedBrush;
        res["CardBrush"] = CurrentCardBrush;
        res["HoverBrush"] = CurrentHoverBrush;
        res["BorderBrushDark"] = CurrentBorderBrush;
        res["AccentBrush"] = CurrentAccentBrush;
        res["AccentHoverBrush"] = Freeze(new SolidColorBrush(accentHover));
        res["AccentSoftBrush"] = CurrentAccentSoftBrush;
        res["AccentTextBrush"] = CurrentAccentTextBrush;
        res["TextPrimaryBrush"] = CurrentTextBrush;
        res["TextMutedBrush"] = CurrentMutedBrush;
    }

    private static Color Parse(string? hex, Color fallback) =>
        TryParseColor(hex, out var c) ? c : fallback;

    private static SolidColorBrush CreateFrozenBrush(string hex, Color fallback) =>
        Freeze(new SolidColorBrush(Parse(hex, fallback)));

    private static SolidColorBrush Freeze(SolidColorBrush brush)
    {
        if (brush.CanFreeze) brush.Freeze();
        return brush;
    }

    private static Color ShiftLightness(Color c, int delta)
    {
        byte Clamp(int v) => (byte)Math.Clamp(v, 0, 255);
        return Color.FromArgb(c.A, Clamp(c.R + delta), Clamp(c.G + delta), Clamp(c.B + delta));
    }

    private static Color Blend(Color a, Color b, double t)
    {
        byte Mix(byte x, byte y) => (byte)Math.Clamp(x + (y - x) * t, 0, 255);
        return Color.FromRgb(Mix(a.R, b.R), Mix(a.G, b.G), Mix(a.B, b.B));
    }
}
