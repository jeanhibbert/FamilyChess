namespace ClashBoard.Game;

public sealed class Piece
{
    public required int Id { get; init; }
    public required Side Side { get; init; }
    public required PieceType Type { get; init; }
    public int X { get; set; }
    public int Y { get; set; }
}

/// <summary>The rule book: who is where, whose turn it is, what is allowed.</summary>
public sealed class Match
{
    public const int Size = 9;
    public static readonly (int X, int Y)[] PowerSquares = [(4, 4), (4, 0), (8, 4), (4, 8), (0, 4)];
    static readonly (int X, int Y)[] Steps = [(1, 0), (-1, 0), (0, 1), (0, -1)];

    public Roster Roster { get; }
    public List<Piece> Pieces { get; } = [];
    public Side Turn { get; private set; } = Side.Sun;
    public bool Over { get; private set; }
    public string Message { get; private set; }
    /// <summary>Goes up by one each time there is a battle, so the browser knows to flash "BATTLE!".</summary>
    public int Battles { get; private set; }

    public Match(Roster roster)
    {
        Roster = roster;
        Message = $"{roster.Sun.Name} goes first.";
        foreach (var side in Enum.GetValues<Side>())
        {
            var army = roster.ArmyOf(side);
            for (int y = 0; y < Size; y++)
                for (int depth = 0; depth < 2; depth++)
                    if (army.Layout[y][depth] != '.')
                        Pieces.Add(new Piece
                        {
                            Id = Pieces.Count + 1, Side = side, Type = army.Find(army.Layout[y][depth]),
                            X = side == Side.Sun ? depth : Size - 1 - depth, Y = y,
                        });
        }
    }

    public Piece? At(int x, int y) => Pieces.FirstOrDefault(p => p.X == x && p.Y == y);

    /// <summary>Spread outwards one step at a time, like water. Pieces in the way stop the spread.</summary>
    public List<(int X, int Y)> LegalMoves(Piece piece)
    {
        var seen = new HashSet<(int, int)> { (piece.X, piece.Y) };
        var edge = new List<(int X, int Y)> { (piece.X, piece.Y) };
        var legal = new List<(int X, int Y)>();
        for (int step = 0; step < piece.Type.Move; step++)
        {
            var next = new List<(int X, int Y)>();
            foreach (var (x, y) in edge)
                foreach (var (dx, dy) in Steps)
                {
                    var sq = (X: x + dx, Y: y + dy);
                    if (sq.X is < 0 or >= Size || sq.Y is < 0 or >= Size || !seen.Add(sq)) continue;
                    var other = At(sq.X, sq.Y);
                    if (other is null || other.Side != piece.Side) legal.Add(sq);
                    if (other is null) next.Add(sq);
                }
            edge = next;
        }
        return legal;
    }

    public bool TryMove(int pieceId, int x, int y)
    {
        var piece = Pieces.FirstOrDefault(p => p.Id == pieceId && p.Side == Turn);
        if (Over || piece is null || !LegalMoves(piece).Contains((x, y))) return false;

        Message = $"{piece.Type.Name} moved.";
        if (At(x, y) is { } enemy)
        {
            // Session 2 replaces this with a real fight. For now the attacker always wins.
            Battles++;
            Pieces.Remove(enemy);
            Message = $"{piece.Type.Name} beat {enemy.Type.Name}!";
        }
        (piece.X, piece.Y) = (x, y);
        EndTurn();
        return true;
    }

    void EndTurn()
    {
        bool wipedOut = Pieces.All(p => p.Side == Turn);
        bool holdsAll = PowerSquares.All(s => At(s.X, s.Y)?.Side == Turn);
        if (wipedOut || holdsAll)
        {
            Over = true;
            Message = $"{Roster.ArmyOf(Turn).Name} wins by {(holdsAll ? "holding all five power squares" : "wiping out the enemy")}!";
            return;
        }
        Turn = Turn == Side.Sun ? Side.Night : Side.Sun;
    }
}
