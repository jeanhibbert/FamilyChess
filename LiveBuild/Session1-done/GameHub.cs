using Microsoft.AspNetCore.SignalR;

namespace ClashBoard;

/// <summary>The letterbox: everything the browser is allowed to ask for. The referee decides, then everyone is told.</summary>
public sealed class GameHub(GameRoom room) : Hub
{
    public override Task OnConnectedAsync() => Clients.Caller.SendAsync("state", room.Describe());
    public Task Move(int pieceId, int x, int y) { room.Move(pieceId, x, y); return TellEveryone(); }
    public Task NewGame() { room.NewGame(); return TellEveryone(); }

    Task TellEveryone() => Clients.All.SendAsync("state", room.Describe());
}
