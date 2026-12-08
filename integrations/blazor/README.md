# Marmotte.DesignSystem for Blazor

This integration is on the `blazor-components` branch. The existing static
catalogue and the framework-neutral kit remain unchanged.

## Run the catalogue

Requires the .NET 10 SDK. From the repository root:

```sh
dotnet build integrations/blazor/Marmotte.Blazor.slnx -c Release
dotnet run --project integrations/blazor/Marmotte.DesignSystem.Blazor.Demo
```

Open [localhost:5182](http://localhost:5182). The page is an Interactive Server
Blazor Web App. The included `http` launch profile selects Development and port
5182 in `dotnet run` and compatible IDEs. Running with `--no-launch-profile`
also resolves the library assets; pass `-- --urls http://localhost:5182` to
keep the same port.

No accounts or external services are needed. The catalogue has a second
route to demonstrate destroying and remounting interactive widgets. All build
runs and images in the demo are local examples. The demo is not hosted on
GitHub Pages.

## Use the Razor class library

1. Reference `Marmotte.DesignSystem.Blazor/Marmotte.DesignSystem.Blazor.csproj`
   or pack it locally with `dotnet pack -c Release`. Nothing is published
   to NuGet from this branch.
2. Add `@using Marmotte.DesignSystem.Blazor` to your app's `_Imports.razor`.
   Add `<MarmotteAssets />` in the document head, keep the app's generated
   `{AssemblyName}.styles.css` link for scoped styles, and use `mm-site` on
   the body or a common ancestor of the controls.
3. Render interactive controls inside an interactive Blazor render mode.
   The example uses Interactive Server. No consumer asset-copy step: the RCL
   stages the shared kit as ASP.NET Core static web assets under
   `_content/Marmotte.DesignSystem.Blazor/`.

```razor
<MmDatePicker Label="Release date"
              Name="releaseDate"
              InlineIcon="true"
              DisabledDates="@(new[] { "2026-12-25" })"
              @bind-Value="releaseDate" />
<MmBadge Tone="info">@releaseDate</MmBadge>

@code {
    private string releaseDate = "2026-12-05";
}
```

| Area | Components |
| --- | --- |
| Building blocks | Wordmark, Button, Card, Badge, CodeWindow, Alert, EmptyState, Progress, Spinner, Typography, Stack |
| Inputs | TextField, TextArea, Checkbox, RadioGroup, Slider, Select, MultiSelect |
| Date and time | DatePicker, DateRange: year, whole month, day, time, local date-time; Marmotte/native mode and disabled dates for days |
| Navigation and feedback | Tabs, SideLayout, Dialog, ToastRegion |
| Rich content and data | Markdown, Carousel, generic DataGrid with cell and editor templates |

Component classes prefix their names with `Mm`. Use `@bind-Value`,
`@bind-Values` or `@bind-Checked` as appropriate. Dates use invariant strings:
`2026`, `2026-12`, `2026-12-05`, `09:30`, `2026-12-05T09:30`. Date ranges
use `@bind-Start` and `@bind-End`. Bounds or disabled days on the client
are not a substitute for validating on your server. These wrappers expose
bindings and native form data; they are not `InputBase<T>` controls and do
not automatically participate in `EditContext` field validation.

The grid filters and sorts local rows and supports direct page access. Its
column templates can render arbitrary Razor fragments. Set `RowKey` to a
stable item identifier and supply a `RowEditor` fragment to opt into editing.
The host owns the editor's form state, validation and persistence. Remote
data providers are not part of this Blazor grid contract.

Text and structural components are rendered by Razor. The select, calendar,
Markdown and carousel behaviors use the existing Web Components in a
JavaScript-owned subtree, so the Blazor renderer never reconciles nodes those
widgets insert or move. Calendar selection and select changes are returned to
.NET as data, and options are created as text nodes. The same Markdown rules
as the shared kit apply: raw HTML and Markdown image fetching are disabled.
A changed slide list remounts the carousel; do not rely on retention of the
active slide or focus when replacing that list. Render modes other than
Interactive Server have not been verified by this catalogue.

## Smoke tests

Start the demo, install Playwright in your Node environment and install its
Chromium, then run `node --test integrations/blazor/tests/demo-smoke.mjs`.
The script accepts `MARMOTTE_BLAZOR_URL` (defaults to loopback port 5182),
`MARMOTTE_PLAYWRIGHT_MODULE` for an alternate module path, and
`CHROMIUM_PATH` for an existing Chromium executable.
