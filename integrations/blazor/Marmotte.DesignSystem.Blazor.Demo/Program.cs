using Marmotte.DesignSystem.Blazor.Demo.Components;

var builder = WebApplication.CreateBuilder(args);
// Also resolve referenced library assets when running an unpublished build
// without a launch profile (which defaults to Production).
builder.WebHost.UseStaticWebAssets();
builder.Services.AddRazorComponents().AddInteractiveServerComponents();

var app = builder.Build();
app.UseAntiforgery();
app.MapStaticAssets();
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
app.Run();
