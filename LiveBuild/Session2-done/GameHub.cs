using Microsoft.AspNetCore.SignalR;

namespace ClashBoard;

/// <summary>The letterbox: everything the browser is allowed to ask for. The referee decides whether to allow it.</summary>
public sealed class GameHub(GameRoom room) : Hub
{
    public override Task OnConnectedAsync() { room.SomeoneArrived(); return Task.CompletedTask; }
    public void Move(int pieceId, int x, int y) => room.Move(pieceId, x, y);
    public void Steer(int side, int dx, int dy, bool fire) => room.Steer(side, dx, dy, fire);
    public void NewGame() => room.NewGame();
}
