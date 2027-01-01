namespace ClashBoard.Game;

public sealed class Piece
{
    public required int Id { get; init; }
    public required Side Side { get; init; }
    public required PieceType Type { get; init; }
    public int X { get; set; }
    public int Y { get; set; }
    public int Health { get; set; }
    /// <summary>An imprisoned piece can't move until the turn counter reaches this.</summary>
    public int JailedUntil { get; set; }
}

public sealed record Fight(Piece Attacker, Piece Defender);
public sealed record LastMove(int FromX, int FromY, int ToX, int ToY);

/// <summary>The board game: who is where, whose turn it is, what is allowed. Knows nothing about networks or drawing.</summary>
public sealed partial class Match
{
    public const int Size = 9;
    public static readonly (int X, int Y)[] PowerSquares = [(4, 4), (4, 0), (8, 4), (4, 8), (0, 4)];
    static readonly (int X, int Y)[] Steps = [(1, 0), (-1, 0), (0, 1), (0, -1)];

    public Roster Roster { get; }
    public List<Piece> Pieces { get; } = [];
    public List<Piece> Fallen { get; } = [];
    public Side Turn { get; private set; } = Side.Sun;
    public int TurnCount { get; private set; }
    public bool Over { get; private set; }
    /// <summary>Null while playing, and also when the game ends in a draw.</summary>
    public Side? Winner { get; private set; }
    public string Message { get; private set; }
    public Fight? Fight { get; private set; }
    public LastMove? LastMove { get; private set; }

    public bool IsDay => TurnCount / Roster.TurnsPerPhase % 2 == 0;
    public int TurnsUntilChange => Roster.TurnsPerPhase - TurnCount % Roster.TurnsPerPhase;

    public Match(Roster roster, bool setUp = true)
    {
        Roster = roster;
        Message = $"{roster.Sun.Name} goes first.";
        if (!setUp) return;
        foreach (var side in Enum.GetValues<Side>())
        {
            var army = roster.ArmyOf(side);
            for (int y = 0; y < Size; y++)
                for (int depth = 0; depth < 2; depth++)
                    if (army.Layout[y][depth] != '.')
                        Add(side, army.Layout[y][depth], side == Side.Sun ? depth : Size - 1 - depth, y);
        }
    }

    public Piece Add(Side side, char letter, int x, int y)
    {
        var type = Roster.ArmyOf(side).Find(letter);
        var piece = new Piece { Id = Pieces.Count + Fallen.Count + 1, Side = side, Type = type, X = x, Y = y, Health = type.Health };
        Pieces.Add(piece);
        return piece;
    }

    public Piece? At(int x, int y) => Pieces.FirstOrDefault(p => p.X == x && p.Y == y);
    public static bool IsPower(int x, int y) => PowerSquares.Contains((x, y));

    /// <summary>Spread outwards one step at a time. Ground pieces can't continue through an occupied square.</summary>
    public List<(int X, int Y)> LegalMoves(Piece piece)
    {
        if (IsJailed(piece)) return [];
        var start = (piece.X, piece.Y);
        var seen = new HashSet<(int, int)> { start };
        var edge = new List<(int X, int Y)> { start };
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
                    if (other is null || piece.Type.Style != "ground") next.Add(sq);
                }
            edge = next;
        }
        return legal;
    }

    public bool TryMove(Side side, int pieceId, int x, int y)
    {
        if (Over || Fight is not null || side != Turn) return false;
        var piece = Pieces.FirstOrDefault(p => p.Id == pieceId && p.Side == side);
        if (piece is null || !LegalMoves(piece).Contains((x, y))) return false;

        LastMove = new(piece.X, piece.Y, x, y);
        if (At(x, y) is { } enemy)
        {
            StartFight(piece, enemy);
            return true;
        }
        (piece.X, piece.Y) = (x, y);
        EndTurn($"{piece.Type.Name} moved.");
        return true;
    }

    void StartFight(Piece attacker, Piece defender)
    {
        Fight = new(attacker, defender);
        Message = $"{attacker.Type.Name} attacks {defender.Type.Name}!";
    }

    Piece Opponent(Piece piece) => piece == Fight!.Attacker ? Fight.Defender : Fight.Attacker;

    /// <summary>What the piece fights as: itself, unless it copies its opponent.</summary>
    public PieceType FightType(Piece piece)
    {
        var other = Opponent(piece).Type;
        return piece.Type.Copies && !other.Copies ? other : piece.Type;
    }

    /// <summary>Board health plus bonuses. Only the defender is already standing on the square, so only they get its bonus.</summary>
    public int FightHealth(Piece piece)
    {
        int health = piece.Type.Copies ? FightType(piece).Health : piece.Health;
        if (IsDay == (piece.Side == Side.Sun)) health += Roster.DayNightBonus;
        if (piece == Fight?.Defender && IsPower(piece.X, piece.Y)) health += Roster.PowerSquareBonus;
        if (Fight is { } fight)
        {
            // Kings change battles on the squares round them: friends are braver, enemies are afraid.
            foreach (var p in Pieces.Where(p => p != piece && Beside(p, fight.Defender.X, fight.Defender.Y)))
                health += p.Side == piece.Side ? p.Type.Inspires : -p.Type.Dread;
        }
        return Math.Max(1, health);
    }

    static bool Beside(Piece p, int x, int y) => Math.Max(Math.Abs(p.X - x), Math.Abs(p.Y - y)) == 1;

    public void FinishFight(int attackerLeft, int defenderLeft)
    {
        var (attacker, defender) = Fight ?? throw new InvalidOperationException("There is no fight to finish.");
        Fight = null;
        // Bonus health is used up first, so it can never leave a piece healthier than it started.
        attacker.Health = After(attacker, attackerLeft);
        defender.Health = After(defender, defenderLeft);
        foreach (var p in new[] { attacker, defender })
            if (p.Health <= 0 && Pieces.Remove(p)) Fallen.Add(p);
        foreach (var (winner, loser) in new[] { (attacker, defender), (defender, attacker) })
            if (winner.Type.Feeds && winner.Health > 0 && loser.Health <= 0) winner.Health = winner.Type.Health;

        if (!Pieces.Contains(attacker) && attacker.Health > 0) // a summoned elemental doesn't stay
        {
            EndTurn($"{attacker.Type.Name} beat {defender.Type.Name} and vanished.");
            return;
        }
        if (attacker.Health > 0) (attacker.X, attacker.Y) = (defender.X, defender.Y);
        EndTurn(attacker.Health > 0 ? $"{attacker.Type.Name} beat {defender.Type.Name} and takes the square."
            : defender.Health > 0 ? $"{defender.Type.Name} held off {attacker.Type.Name}."
            : $"{attacker.Type.Name} and {defender.Type.Name} knocked each other out.");
    }

    /// <summary>A copycat only lends out its shape, so if it survives it turns back unhurt.</summary>
    static int After(Piece p, int left) => p.Type.Copies && left > 0 ? p.Health : Math.Min(p.Health, left);

    void EndTurn(string message)
    {
        Message = message;
        foreach (var p in Pieces.Where(p => p.Side == Turn && IsPower(p.X, p.Y)))
            p.Health = Math.Min(p.Type.Health, p.Health + 1);
        foreach (var healer in Pieces.Where(p => p.Side == Turn && p.Type.Mends > 0))
            foreach (var p in Pieces.Where(p => p.Side == Turn && Beside(p, healer.X, healer.Y)))
                p.Health = Math.Min(p.Type.Health, p.Health + healer.Type.Mends);

        bool sunAlive = Pieces.Any(p => p.Side == Side.Sun), nightAlive = Pieces.Any(p => p.Side == Side.Night);
        bool holdsAll = PowerSquares.All(s => At(s.X, s.Y)?.Side == Turn);
        if (!sunAlive || !nightAlive || holdsAll)
        {
            Over = true;
            Winner = holdsAll ? Turn : sunAlive ? Side.Sun : nightAlive ? Side.Night : null;
            Message = Winner is null ? "The last two pieces knocked each other out. It's a draw!"
                : $"{Roster.ArmyOf(Winner.Value).Name} wins by {(holdsAll ? "holding all five power squares" : "wiping out the enemy")}!";
            return;
        }

        // Normally this runs once. It only skips a side whose pieces are all imprisoned and has no spell to cast.
        while (true)
        {
            TurnCount++;
            Turn = Turn == Side.Sun ? Side.Night : Side.Sun;
            if (Pieces.Any(p => p.Side == Turn && LegalMoves(p).Count > 0) || Spells().Any(s => s.Ready)) return;
            Message += $" {Roster.ArmyOf(Turn).Name} can't move, so the turn is skipped.";
        }
    }
}
