using ClashBoard.Game;

namespace ClashBoard;

/// <summary>The referee. Holds the one true copy of the game and describes it to the browser.</summary>
public sealed class GameRoom(IWebHostEnvironment env)
{
    readonly Lock gate = new(); // one request at a time, please
    readonly string rosterPath = Path.Combine(env.ContentRootPath, "pieces.json");
    Match? match;

    Match Match => match ??= new Match(Roster.Load(rosterPath));

    public void Move(int pieceId, int x, int y) { lock (gate) Match.TryMove(pieceId, x, y); }
    public void NewGame() { lock (gate) match = new Match(Roster.Load(rosterPath)); }

    public object Describe()
    {
        lock (gate)
            return new
            {
                Match.Roster.Title,
                armies = new[] { Match.Roster.Sun, Match.Roster.Night },
                turn = (int)Match.Turn, Match.Over, Match.Message, Match.Battles,
                power = Match.PowerSquares.Select(p => new[] { p.X, p.Y }).ToArray(),
                pieces = Match.Pieces.Select(p => new
                {
                    p.Id, side = (int)p.Side, letter = p.Type.Letter, p.X, p.Y,
                    moves = p.Side == Match.Turn && !Match.Over ? Match.LegalMoves(p).Select(m => new[] { m.X, m.Y }).ToArray() : [],
                }).ToArray(),
            };
    }
}
