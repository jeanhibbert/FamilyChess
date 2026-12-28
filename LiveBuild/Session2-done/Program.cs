using System.Diagnostics;
using ClashBoard;

const string Url = "http://localhost:5000";

var builder = WebApplication.CreateBuilder();
builder.Logging.AddFilter("Microsoft", LogLevel.Warning);
builder.WebHost.UseUrls(Url);
builder.Services.AddSignalR();
builder.Services.AddSingleton<GameRoom>();
builder.Services.AddHostedService(s => s.GetRequiredService<GameRoom>()); // starts the battle clock

var app = builder.Build();
app.UseDefaultFiles();
// "no-cache" makes browsers check for changes, so an edited file shows up on refresh.
app.UseStaticFiles(new StaticFileOptions { OnPrepareResponse = c => c.Context.Response.Headers.CacheControl = "no-cache" });
app.MapHub<GameHub>("/hub");

app.Lifetime.ApplicationStarted.Register(() =>
{
    Console.WriteLine($"\n  The game is running at {Url}. Press Ctrl+C here to stop it.\n");
    if (args.Contains("--open")) Process.Start(new ProcessStartInfo(Url) { UseShellExecute = true });
});

try { app.Run(); }
catch (IOException e) when (e.Message.Contains("address already in use"))
{
    Console.WriteLine("The game is already running in another window. Close that one first.");
}
