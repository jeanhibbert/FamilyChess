using System.Diagnostics;
using ClashBoard.Game;
using Microsoft.AspNetCore.SignalR;

namespace ClashBoard;

/// <summary>
/// The referee. Holds the one true copy of the game, runs arena fights in real time and tells every browser what to draw.
/// Browsers only send requests, so nobody's screen can disagree and nobody can cheat.
/// </summary>
public sealed class GameRoom : BackgroundService
{
    sealed class Player { public required string Id; public string Name = "Player"; public long Queue; }
    sealed class Connection { public required Player Player; public bool NeedsState = true; public Task Sending = Task.CompletedTask; }
    /// <summary>Before a battle each side says how it wants to fight. Null means that side hasn't chosen yet.</summary>
    sealed class Ballot { public readonly bool?[] FirstPerson = new bool?[2]; public double Left = VoteSeconds; }

    const double ResultSeconds = 2.5, VoteSeconds = 12;

    readonly Lock gate = new();
    readonly IHubContext<GameHub> hub;
    readonly ILogger<GameRoom> log;
    readonly string rosterPath, artFolder;
    readonly string[] lanUrls;
    readonly Dictionary<string, Player> players = [];
    readonly Dictionary<string, Connection> connections = [];
    readonly Player?[] seats = new Player?[2];
    Match match;
    Arena? arena;
    Ballot? ballot;
    double resultLeft;
    long frameNo;
    string? notice;
    long queue;

    public GameRoom(IHubContext<GameHub> hub, IWebHostEnvironment env, LanAddresses lan, ILogger<GameRoom> log)
    {
        this.hub = hub;
        this.log = log;
        lanUrls = lan.Urls;
        rosterPath = Path.Combine(env.ContentRootPath, "pieces.json");
        artFolder = Path.Combine(env.ContentRootPath, "wwwroot", "art");
        match = new Match(Roster.Load(rosterPath));
    }

    // ---- Requests from browsers ----

    public void Join(string connectionId, string playerId, string name)
    {
        if (string.IsNullOrEmpty(playerId) || playerId.Length > 64) return;
        lock (gate)
        {
            if (!players.TryGetValue(playerId, out var player))
                players[playerId] = player = new() { Id = playerId, Queue = ++queue };
            Rename(player, name);
            connections[connectionId] = new() { Player = player };
            Changed();
        }
    }

    public void Leave(string connectionId)
    {
        lock (gate)
        {
            if (!connections.Remove(connectionId, out var gone)) return;
            // A seated player keeps the seat, so refreshing the page doesn't lose it.
            if (!IsOnline(gone.Player) && !seats.Contains(gone.Player)) players.Remove(gone.Player.Id);
            else if (!IsOnline(gone.Player)) LetGo(gone.Player);
            Changed();
        }
    }

    /// <summary>choice is "sun", "night", "both" or "watch".</summary>
    public void Sit(string connectionId, string choice, string name)
    {
        lock (gate)
        {
            if (PlayerOf(connectionId) is not { } player) return;
            int[] wanted = choice switch { "sun" => [0], "night" => [1], "both" => [0, 1], "watch" => [], _ => [-1] };
            if (wanted.Contains(-1)) return;
            Rename(player, name);
            if (wanted.All(s => seats[s] is null || seats[s] == player || !IsOnline(seats[s]!)))
            {
                LetGo(player);
                for (int s = 0; s < 2; s++)
                    if (wanted.Contains(s)) seats[s] = player;
                    else if (seats[s] == player) seats[s] = null;
                if (wanted.Length == 0) player.Queue = ++queue;
            }
            Changed();
        }
    }

    public void Move(string connectionId, int pieceId, int x, int y) =>
        TakeTurn(connectionId, () => match.TryMove(match.Turn, pieceId, x, y));

    public void Cast(string connectionId, string spell, int pieceId, int x, int y) =>
        TakeTurn(connectionId, () => match.TryCast(match.Turn, spell, pieceId, x, y));

    void TakeTurn(string connectionId, Func<bool> action)
    {
        lock (gate)
        {
            if (PlayerOf(connectionId) is not { } player || seats[(int)match.Turn] != player || !BothReady) return;
            if (!action()) return;
            notice = null;
            if (match.Fight is not null)
            {
                // A battle is about to start. Unless pieces.json has already decided, the two players vote on how to fight it.
                if (match.Roster.FirstPerson == "vote") ballot = new();
                else StartFight(match.Roster.FirstPerson == "always");
            }
            Changed();
        }
    }

    /// <summary>First person only happens when both sides ask for it. One player holding both seats answers for both.</summary>
    public void Vote(string connectionId, int side, bool firstPerson)
    {
        lock (gate)
        {
            if (ballot is null || side is not (0 or 1) || PlayerOf(connectionId) is not { } player || seats[side] != player) return;
            for (int s = 0; s < 2; s++)
                if (seats[s] == player && (s == side || seats[0] == seats[1])) ballot.FirstPerson[s] = firstPerson;
            if (ballot.FirstPerson.All(v => v is not null)) StartFight(ballot.FirstPerson.All(v => v == true));
            Changed();
        }
    }

    void StartFight(bool firstPerson)
    {
        ballot = null;
        var fight = match.Fight!;
        bool sunAttacks = fight.Attacker.Side == Side.Sun;
        var (sun, night) = sunAttacks ? (fight.Attacker, fight.Defender) : (fight.Defender, fight.Attacker);
        int t = match.Roster.Toughness;
        var (sunType, nightType) = (match.FightType(sun), match.FightType(night));
        int sunHealth = match.FightHealth(sun) * t, nightHealth = match.FightHealth(night) * t;
        arena = new Arena(sunType, sunHealth, nightType, nightHealth, Random.Shared.NextDouble() * Math.Tau,
            match.Roster.Chaos ? Arena.RandomTwist(sunType, nightType, Random.Shared) : Twist.None, firstPerson);
        resultLeft = ResultSeconds;
        Changed();
    }

    /// <summary>aim is where the player is pointing by hand, or null to face the way they walk.</summary>
    public void Steer(string connectionId, int side, int dx, int dy, bool fire, double? aim, bool boost, int powers)
    {
        lock (gate)
            if (side is 0 or 1 && arena is not null && PlayerOf(connectionId) is { } player && seats[side] == player)
                arena.Fighters[side].SetInput(dx, dy, fire, aim, boost, powers);
    }

    public void NewGame(string connectionId)
    {
        lock (gate)
        {
            if (PlayerOf(connectionId) is not { } player || !seats.Contains(player)) return;
            notice = null;
            var roster = match.Roster;
            try { roster = Roster.Load(rosterPath); }
            catch (Exception e) when (e is IOException or InvalidDataException or System.Text.Json.JsonException)
            {
                log.LogWarning("pieces.json was not loaded: {Problem}", e.Message);
                var line = (e as System.Text.Json.JsonException)?.LineNumber is { } n ? $" near line {n + 1}" : "";
                notice = $"Still using the old pieces: there is a mistake in pieces.json{line}. {e.Message.Split(" could not be mapped")[0]}";
            }
            if (match.Over) WinnerStaysOn();
            match = new Match(roster);
            arena = null;
            ballot = null;
            Changed();
        }
    }

    // ---- Helpers (always called while holding the lock) ----

    Player? PlayerOf(string connectionId) => connections.GetValueOrDefault(connectionId)?.Player;
    bool IsOnline(Player p) => connections.Values.Any(c => c.Player == p);
    bool BothReady => seats.All(p => p is not null && IsOnline(p));
    IEnumerable<Player> Watchers => players.Values.Where(p => !seats.Contains(p) && IsOnline(p)).OrderBy(p => p.Queue);
    void Changed() { foreach (var c in connections.Values) c.NeedsState = true; }

    static void Rename(Player player, string? name)
    {
        name = name?.Trim() ?? "";
        if (name.Length > 0) player.Name = name[..Math.Min(16, name.Length)];
    }

    /// <summary>Release the controls of anyone who has gone, so their fighter doesn't keep running.</summary>
    void LetGo(Player player)
    {
        for (int s = 0; s < 2; s++)
            if (seats[s] == player) arena?.Fighters[s].SetInput(0, 0, false);
    }

    /// <summary>After a finished game the loser swaps with whoever has been watching longest.</summary>
    void WinnerStaysOn()
    {
        if (match.Winner is not { } winner || seats[0] == seats[1] || Watchers.FirstOrDefault() is not { } next) return;
        int loserSeat = 1 - (int)winner;
        if (seats[loserSeat] is { } loser) loser.Queue = ++queue;
        seats[loserSeat] = next;
    }

    // ---- The clock ----

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(10));
        var clock = Stopwatch.StartNew();
        double last = 0, owed = 0;
        while (await timer.WaitForNextTickAsync(stop))
        {
            double now = clock.Elapsed.TotalSeconds;
            owed = Math.Min(owed + now - last, 0.25);
            last = now;
            try
            {
                lock (gate)
                {
                    bool stepped = false;
                    for (; owed >= Arena.Dt; owed -= Arena.Dt)
                    {
                        if (ballot is not null && BothReady && (ballot.Left -= Arena.Dt) <= 0)
                            StartFight(ballot.FirstPerson.All(v => v == true)); // anyone who didn't choose gets the view from above
                        else if (arena is not null && BothReady) { StepFight(); stepped = true; }
                    }
                    Send(stepped);
                    arena?.Events.Clear(); // each sound and flash is sent once
                }
            }
            catch (Exception e) { log.LogError(e, "Something went wrong in the game clock."); }
        }
    }

    void StepFight()
    {
        frameNo++;
        if (!arena!.Over) { arena.Step(); return; }
        if ((resultLeft -= Arena.Dt) > 0) return;

        // Round up: a survivor with any strength left always has at least 1 health on the board.
        int Left(Side s) => (int)Math.Ceiling(arena.Fighters[(int)s].Health / (double)match.Roster.Toughness);
        match.FinishFight(Left(match.Fight!.Attacker.Side), Left(match.Fight.Defender.Side));
        arena = null;
        Changed();
    }

    /// <summary>A browser that can't keep up just misses a frame; it never holds up the others.</summary>
    void Send(bool frame)
    {
        object? state = null, fight = null;
        foreach (var (id, c) in connections)
        {
            if (!c.Sending.IsCompleted) continue;
            if (c.NeedsState)
            {
                c.NeedsState = false;
                c.Sending = hub.Clients.Client(id).SendAsync("state", state ??= DescribeState(), DescribeYou(c.Player));
            }
            else if (frame && arena is not null)
                c.Sending = hub.Clients.Client(id).SendAsync("fight", fight ??= DescribeArena(arena, frameNo));
        }
    }

    object DescribeYou(Player p) => new
    {
        seats = Enumerable.Range(0, 2).Where(s => seats[s] == p).ToArray(),
        place = Watchers.ToList().IndexOf(p) + 1,
    };

    object DescribeState()
    {
        var r = match.Roster;
        object Army(Army a) => new { a.Name, a.Color, pieces = a.Pieces.Concat(r.Elementals) };
        return new
        {
            r.Title, r.Toughness, r.DayNightBonus, r.PowerSquareBonus, r.TurnsPerPhase,
            armies = new[] { Army(r.Sun), Army(r.Night) },
            art = Directory.Exists(artFolder) ? Directory.GetFiles(artFolder, "*.png").Select(Path.GetFileName).ToArray() : [],
            lanUrls,
            seats = seats.Select(p => p is null ? null : new { p.Name, online = IsOnline(p) }).ToArray(),
            watchers = Watchers.Select(p => p.Name).ToArray(),
            ready = BothReady,
            turn = (int)match.Turn,
            match.IsDay, match.TurnsUntilChange, match.Over,
            winner = (int?)match.Winner,
            message = notice ?? match.Message,
            match.LastMove,
            power = Match.PowerSquares.Select(p => new[] { p.X, p.Y }).ToArray(),
            pieces = match.Pieces.Select(p => new
            {
                p.Id, side = (int)p.Side, letter = p.Type.Letter, p.X, p.Y, p.Health, jailed = match.IsJailed(p),
                moves = p.Side == match.Turn && !match.Over && match.Fight is null
                    ? match.LegalMoves(p).Select(m => new[] { m.X, m.Y }).ToArray() : [],
            }).ToArray(),
            fallen = match.Fallen.Select(p => new { p.Id, side = (int)p.Side, letter = p.Type.Letter }).ToArray(),
            spells = match.Spells().Select(s => new { s.Id, s.Name, s.Hint, s.First, s.Hint2, second = s.Second?.Select(q => new[] { q.X, q.Y }), s.Used, s.Ready }).ToArray(),
            vote = ballot is null ? null : new { left = Math.Round(ballot.Left, 1), seconds = VoteSeconds, firstPerson = ballot.FirstPerson },
            fight = arena is null ? null : DescribeArena(arena, frameNo),
        };
    }

    static double R(double v) => Math.Round(v, 1);

    /// <summary>frame counts the steps of the clock, so browsers can line the pictures up evenly even if they arrive unevenly.</summary>
    static object DescribeArena(Arena a, long frame)
    {
        return new
        {
            frame, step = Arena.Dt, a.FirstPerson,
            a.Countdown, time = R(a.Time), a.Over,
            twist = a.Twist.ToString(),
            // With the light walls twist the trails are real, so every screen has to draw the same ones.
            walls = a.Twist != Twist.LightWalls ? null
                : a.Trails.Select(t => t.Select(p => new[] { R(p.X), R(p.Y), Math.Round(a.Time - p.Born, 2) }).ToArray()).ToArray(),
            meteors = a.Meteors.Select(m => new { x = R(m.X), y = R(m.Y), left = Math.Round(m.Left, 2), m.Fuse, r = m.R, m.Owner }).ToArray(),
            suddenDeath = a.Time >= Arena.SuddenDeathAt,
            fighters = a.Fighters.Select(f => new
            {
                letter = f.Type.Letter, f.Type.Name, attack = f.Type.Attack.Name, f.Type.Attack.Look, f.Health, f.MaxHealth, x = R(f.X), y = R(f.Y), angle = Math.Round(f.Angle, 3),
                ready = Math.Round(1 - f.Cooldown / f.Type.Attack.Cooldown, 2), slowed = f.SlowLeft > 0, dashing = f.DashLeft > 0, shielded = f.ShieldLeft > 0 || f.BubbleLeft > 0,
                f.Type.Attack.Kind, boost = Math.Round(1 - f.BoostWait / Fighter.BoostEvery, 2), boosting = f.BoostLeft > 0, aimed = f.Aim is not null,
                frozen = f.FrozenLeft > 0, ghost = f.GhostLeft > 0, f.Disarmed, f.Type.Armor,
                powers = f.Type.Powers.Select((p, n) => new { p.Name, p.Kind, ready = Math.Round(1 - f.PowerWait[n] / p.Cooldown, 2) }).ToArray(),
            }).ToArray(),
            rocks = a.Rocks.Select(r => new[] { R(r.X), R(r.Y), r.R }).ToArray(),
            shots = a.Shots.Select(s => new { s.Id, s.Owner, x = R(s.X), y = R(s.Y), angle = Math.Round(Math.Atan2(s.Vy, s.Vx), 3), s.Attack.Size, s.Attack.Look }).ToArray(),
            waves = a.Waves.Select(w => new { w.Owner, x = R(w.X), y = R(w.Y), r = R(w.R), max = w.Attack.Range, w.Attack.Look }).ToArray(),
            events = a.Events.ToArray(),
        };
    }
}
