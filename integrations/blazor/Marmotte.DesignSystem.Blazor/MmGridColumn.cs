using Microsoft.AspNetCore.Components;

namespace Marmotte.DesignSystem.Blazor;

public sealed record MmGridColumn<TItem>(
    string Title,
    Func<TItem, string> Text,
    RenderFragment<TItem>? Template = null,
    bool Sortable = true,
    bool Filterable = true);
