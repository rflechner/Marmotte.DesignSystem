namespace Marmotte.DesignSystem.Blazor;

public static class MarmotteAsset
{
    public const string Root = "_content/Marmotte.DesignSystem.Blazor/";
    public static string Url(string relativePath) => Root + relativePath;
}

public sealed record MmSlide(string Src, string Alt, string Caption);
