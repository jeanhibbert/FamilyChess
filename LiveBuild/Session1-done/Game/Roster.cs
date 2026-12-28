using System.Text.Json;

namespace ClashBoard.Game;

public enum Side { Sun, Night }

/// <summary>Everything in pieces.json. Reloaded at the start of each new game.</summary>
public sealed record Roster
{
    public required string Title { get; init; }
    public required Army Sun { get; init; }
    public required Army Night { get; init; }

    public Army ArmyOf(Side side) => side == Side.Sun ? Sun : Night;

    static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
        { ReadCommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true };

    public static Roster Load(string path) => JsonSerializer.Deserialize<Roster>(File.ReadAllText(path), Options)!;
}

public sealed record Army
{
    public required string Name { get; init; }
    public required string Color { get; init; }
    public required string[] Layout { get; init; }
    public required PieceType[] Pieces { get; init; }

    public PieceType Find(char letter) => Pieces.Single(p => p.Letter == letter.ToString());
}

public sealed record PieceType
{
    public required string Letter { get; init; }
    public required string Name { get; init; }
    public required int Move { get; init; }
    public required int Health { get; init; }
}
