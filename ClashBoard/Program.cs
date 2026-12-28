using System.Diagnostics;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using ClashBoard;

// --local : only this PC can connect      --open : open the game in the browser once it's running
const int Port = 5000;
bool local = args.Contains("--local");

var builder = WebApplication.CreateBuilder();
builder.Logging.AddFilter("Microsoft", LogLevel.Warning);
builder.WebHost.UseUrls($"http://{(local ? "localhost" : "0.0.0.0")}:{Port}");
builder.Services.AddSignalR();
builder.Services.AddSingleton(new LanAddresses(local ? [] : FindLanAddresses()));
builder.Services.AddSingleton<GameRoom>();
builder.Services.AddHostedService(s => s.GetRequiredService<GameRoom>());

var app = builder.Build();
app.UseDefaultFiles();
// "no-cache" makes browsers check for changes, so an edited file shows up on refresh.
app.UseStaticFiles(new StaticFileOptions { OnPrepareResponse = c => c.Context.Response.Headers.CacheControl = "no-cache" });
app.MapHub<GameHub>("/hub");

app.Lifetime.ApplicationStarted.Register(() =>
{
    Console.WriteLine($"\n  The game is running. On this PC open:  http://localhost:{Port}");
    foreach (var url in app.Services.GetRequiredService<LanAddresses>().Urls)
        Console.WriteLine($"  On the other PCs open:                 {url}");
    Console.WriteLine("  Press Ctrl+C here to stop it.\n");
    if (args.Contains("--open"))
        Process.Start(new ProcessStartInfo($"http://localhost:{Port}") { UseShellExecute = true });
});

try { app.Run(); }
catch (IOException e) when (e.Message.Contains("address already in use"))
{
    Console.WriteLine($"Port {Port} is already being used. Is the game already running in another window?");
}

// Real network adapters only: ones with a router (gateway), which skips most virtual adapters.
static string[] FindLanAddresses() => NetworkInterface.GetAllNetworkInterfaces()
    .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
    .Select(n => n.GetIPProperties())
    .Where(p => p.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork))
    .SelectMany(p => p.UnicastAddresses)
    .Where(a => a.Address.AddressFamily == AddressFamily.InterNetwork)
    .Select(a => $"http://{a.Address}:{Port}").Distinct().ToArray();

public sealed record LanAddresses(string[] Urls);
