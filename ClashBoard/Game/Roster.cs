using System.Text.Json;
using System.Text.Json.Serialization;

namespace ClashBoard.Game;

public enum Side { Sun, Night }

/// <summary>Everything in pieces.json. Reloaded at the start of each new game.</summary>
public sealed record Roster
{
    public string Title { get; init; } = "Clash Board";
    public int TurnsPerPhase { get; init; } = 6;
    public int DayNightBonus { get; init; } = 2;
    public int PowerSquareBonus { get; init; } = 3;
    public int Toughness { get; init; } = 3;
    /// <summary>Gives every battle a random twist.</summary>
    public bool Chaos { get; init; } = true;
    /// <summary>"vote" asks both players before each battle, "always" and "never" skip the question.</summary>
    public string FirstPerson { get; init; } = "vote";
    public required Army Sun { get; init; }
    public required Army Night { get; init; }
    public PieceType[] Elementals { get; init; } = [];

    public Army ArmyOf(Side side) => side == Side.Sun ? Sun : Night;

    static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow, // catches typos like "helth"
    };

    public static Roster Load(string path)
    {
        var roster = JsonSerializer.Deserialize<Roster>(File.ReadAllText(path), Options)
            ?? throw new InvalidDataException("pieces.json is empty.");
        Check(roster.TurnsPerPhase > 0, "turnsPerPhase must be at least 1.");
        Check(roster.Toughness > 0, "toughness must be at least 1.");
        Check(roster.DayNightBonus >= 0 && roster.PowerSquareBonus >= 0, "bonuses can't be negative.");
        Check(roster.FirstPerson is "vote" or "always" or "never", "firstPerson must be \"vote\", \"always\" or \"never\".");
        roster.Sun.Validate();
        roster.Night.Validate();
        (roster.Sun with { Name = "Elementals", Pieces = roster.Elementals }).ValidatePieces();
        return roster;
    }

    internal static void Check(bool ok, string problem)
    {
        if (!ok) throw new InvalidDataException(problem);
    }
}

public sealed record Army
{
    public required string Name { get; init; }
    public required string Color { get; init; }
    public required string[] Layout { get; init; }
    public required PieceType[] Pieces { get; init; }

    public PieceType Find(char letter) => Pieces.Single(p => p.Letter == letter.ToString());

    internal void Validate()
    {
        Roster.Check(Layout.Length == Match.Size && Layout.All(r => r.Length == 2),
            $"{Name}: layout needs {Match.Size} rows of 2 characters.");
        ValidatePieces();
        foreach (var c in Layout.SelectMany(r => r).Where(c => c != '.'))
            Roster.Check(Pieces.Any(p => p.Letter == c.ToString()), $"{Name}: layout uses '{c}' but no piece has that letter.");
        Roster.Check(Layout.Any(r => r != ".."), $"{Name}: layout has no pieces in it.");
    }

    internal void ValidatePieces()
    {
        foreach (var p in Pieces)
        {
            Roster.Check(p.Letter.Length == 1 && Pieces.Count(q => q.Letter == p.Letter) == 1,
                $"{Name}: {p.Name} needs a single letter that no other piece uses.");
            Roster.Check(p.Health > 0 && p.Move > 0, $"{p.Name}: health and move must be at least 1.");
            Roster.Check(p.Style is "ground" or "fly" or "teleport", $"{p.Name}: unknown style '{p.Style}'.");
            Roster.Check(PieceType.Speeds.ContainsKey(p.Speed), $"{p.Name}: unknown speed '{p.Speed}'.");
            var a = p.Attack;
            Roster.Check(a.Kind is "swing" or "shot" or "dash" or "wave", $"{p.Name}: unknown attack kind '{a.Kind}'.");
            Roster.Check(a.Damage > 0 && a.Cooldown >= 0.1 && a.Range > 0, $"{p.Name}: attack needs damage, range and a cooldown of 0.1 or more.");
            Roster.Check(a.Speed is >= 50 and <= 2000, $"{p.Name}: attack speed must be 50 to 2000.");
            Roster.Check(a.Size is > 0 and <= 60 && a.Bounces >= 0 && a.Slow >= 0 && a.Homing >= 0 && a.Drain >= 0 && a.Shield >= 0,
                $"{p.Name}: attack size must be 1 to 60 and extras can't be negative.");
        }
    }
}

public sealed record PieceType
{
    public static readonly IReadOnlyDictionary<string, double> Speeds = new Dictionary<string, double>
        { ["slow"] = 135, ["medium"] = 185, ["fast"] = 220, ["veryfast"] = 260 };

    public required string Letter { get; init; }
    public required string Name { get; init; }
    public required int Move { get; init; }
    public required string Style { get; init; }
    public required int Health { get; init; }
    public required string Speed { get; init; }
    /// <summary>Turns into whatever it is fighting.</summary>
    public bool Copies { get; init; }
    public bool Caster { get; init; }
    public required Attack Attack { get; init; }
}

public sealed record Attack
{
    public required string Name { get; init; }
    public required string Kind { get; init; }
    public required int Damage { get; init; }
    public required double Cooldown { get; init; }
    public required double Range { get; init; }
    public double Arc { get; init; } = 90;
    public double Speed { get; init; } = 400;
    public double Size { get; init; } = 8;
    public int Bounces { get; init; }
    public double Slow { get; init; }
    public double Homing { get; init; }
    public int Drain { get; init; }
    public bool Jumps { get; init; }
    public double Shield { get; init; }
    /// <summary>How it is drawn. Only the browser uses this.</summary>
    public string Look { get; init; } = "magic";
}
