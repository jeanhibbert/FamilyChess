using Microsoft.AspNetCore.SignalR;

namespace ClashBoard;

/// <summary>The front door: everything a browser is allowed to ask for. GameRoom decides whether to allow it.</summary>
public sealed class GameHub(GameRoom room) : Hub
{
    public void Hello(string playerId, string name) => room.Join(Context.ConnectionId, playerId, name);
    public void Sit(string choice, string name) => room.Sit(Context.ConnectionId, choice, name);
    public void Move(int pieceId, int x, int y) => room.Move(Context.ConnectionId, pieceId, x, y);
    public void Cast(string spell, int pieceId, int x, int y) => room.Cast(Context.ConnectionId, spell, pieceId, x, y);
    public void Vote(int side, bool firstPerson) => room.Vote(Context.ConnectionId, side, firstPerson);
    public void Steer(int side, int dx, int dy, bool fire, double? aim, bool boost, int powers) => room.Steer(Context.ConnectionId, side, dx, dy, fire, aim, boost, powers);
    public void NewGame() => room.NewGame(Context.ConnectionId);

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        room.Leave(Context.ConnectionId);
        return Task.CompletedTask;
    }
}
