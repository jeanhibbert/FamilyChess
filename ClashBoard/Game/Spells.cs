namespace ClashBoard.Game;

/// <summary>
/// One spell, ready to show as a button. First is the pieces you can pick; Second is the squares you pick after that.
/// Either can be null, meaning that step isn't needed.
/// </summary>
public sealed record Spell(string Id, string Name, string Hint, int[]? First = null, string? Hint2 = null, (int X, int Y)[]? Second = null, bool Used = false)
{
    public bool Ready => !Used && First is not { Length: 0 } && Second is not { Length: 0 };
}

/// <summary>The leader's seven spells. Each can be cast once per game and uses up the turn. Power squares are protected from magic.</summary>
public sealed partial class Match
{
    readonly HashSet<(Side, string)> usedSpells = [];

    public bool IsJailed(Piece p) => TurnCount < p.JailedUntil;

    public List<Spell> Spells()
    {
        var caster = Pieces.FirstOrDefault(p => p.Side == Turn && p.Type.Caster);
        if (Over || Fight is not null || caster is null || IsJailed(caster)) return [];

        var open = Pieces.Where(p => !IsPower(p.X, p.Y)).ToList();
        int[] Ids(IEnumerable<Piece> pieces) => pieces.Select(p => p.Id).ToArray();
        var mine = open.Where(p => p.Side == Turn);
        var enemies = open.Where(p => p.Side != Turn);
        var squares = Enumerable.Range(0, Size * Size).Select(i => (X: i % Size, Y: i / Size)).Where(s => !IsPower(s.X, s.Y));

        Spell[] all =
        [
            new("teleport", "Teleport", "Pick one of your pieces to send anywhere.", Ids(mine.Where(p => !IsJailed(p))),
                "Pick where it goes. Landing on an enemy starts a fight.", squares.Where(s => At(s.X, s.Y)?.Side != Turn).ToArray()),
            new("heal", "Heal", "Pick a hurt piece to make it fully healthy.", Ids(mine.Where(p => p.Health < p.Type.Health))),
            new("shift", "Shift time", IsDay ? "Turns day into night." : "Turns night into day."),
            new("exchange", "Exchange", "Pick any piece, yours or theirs.", open.Count > 1 ? Ids(open) : [],
                "Pick the piece it swaps places with.", open.Select(p => (p.X, p.Y)).ToArray()),
            new("summon", "Summon elemental", "Pick an enemy. An elemental fights it for you, then vanishes.", Roster.Elementals.Length > 0 ? Ids(enemies) : []),
            new("revive", "Revive", "Pick a beaten piece from the side of the board.", Ids(Fallen.Where(p => p.Side == Turn)),
                "Pick an empty square next to your leader.",
                squares.Where(s => At(s.X, s.Y) is null && Math.Abs(s.X - caster.X) <= 1 && Math.Abs(s.Y - caster.Y) <= 1).ToArray()),
            new("imprison", "Imprison", $"Pick an enemy. It can't move for {Roster.TurnsPerPhase} turns.", Ids(enemies)),
        ];
        return all.Select(s => s with { Used = usedSpells.Contains((Turn, s.Id)) }).ToList();
    }

    public bool TryCast(Side side, string spellId, int pieceId, int x, int y)
    {
        if (side != Turn || Spells().FirstOrDefault(s => s.Id == spellId) is not { Ready: true } spell) return false;
        if (spell.First is not null && !spell.First.Contains(pieceId)) return false;
        if (spell.Second is not null && !spell.Second.Contains((x, y))) return false;

        var target = Pieces.Concat(Fallen).FirstOrDefault(p => p.Id == pieceId);
        var there = At(x, y);
        if (spellId == "exchange" && there == target) return false;

        usedSpells.Add((side, spellId));
        LastMove = null;
        string caster = Pieces.First(p => p.Side == side && p.Type.Caster).Type.Name, name = target?.Type.Name ?? "";
        switch (spellId)
        {
            case "teleport":
                LastMove = new(target!.X, target.Y, x, y);
                if (there is not null) { StartFight(target, there); return true; }
                (target.X, target.Y) = (x, y);
                EndTurn($"{caster} teleported {name}.");
                break;
            case "heal":
                target!.Health = target.Type.Health;
                EndTurn($"{caster} healed {name}.");
                break;
            case "shift":
                TurnCount += TurnsUntilChange - 1; // ending the turn adds the last one
                EndTurn($"{caster} shifted time!");
                break;
            case "exchange":
                (target!.X, target.Y, there!.X, there.Y) = (there.X, there.Y, target.X, target.Y);
                EndTurn($"{caster} swapped {name} and {there.Type.Name}.");
                break;
            case "summon":
                var type = Roster.Elementals[Random.Shared.Next(Roster.Elementals.Length)];
                StartFight(new Piece { Id = 0, Side = side, Type = type, X = target!.X, Y = target.Y, Health = type.Health }, target);
                break;
            case "revive":
                Fallen.Remove(target!);
                target!.Health = target.Type.Health;
                target.JailedUntil = 0;
                (target.X, target.Y) = (x, y);
                Pieces.Add(target);
                EndTurn($"{caster} brought back {name}.");
                break;
            case "imprison":
                target!.JailedUntil = TurnCount + 1 + Roster.TurnsPerPhase;
                EndTurn($"{caster} imprisoned {name}.");
                break;
        }
        return true;
    }
}
