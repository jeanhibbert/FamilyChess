using System.Diagnostics;
using ClashBoard.Game;
using Microsoft.AspNetCore.SignalR;

namespace ClashBoard;

/// <summary>The referee. Holds the one true copy of the game, runs the battles and tells the browser what to draw.</summary>
public sealed class GameRoom : BackgroundService
{
    const double ResultSeconds = 2.5;

    readonly Lock gate = new(); // one thing at a time, please
    readonly IHubContext<GameHub> hub;
    readonly ILogger<GameRoom> log;
    readonly string rosterPath;
    Match match;
    Arena? arena;
    double resultLeft;
    bool changed;
    Task sending = Task.CompletedTask;

    public GameRoom(IHubContext<GameHub> hub, IWebHostEnvironment env, ILogger<GameRoom> log)
    {
        this.hub = hub;
        this.log = log;
        rosterPath = Path.Combine(env.ContentRootPath, "pieces.json");
        match = new Match(Roster.Load(rosterPath));
    }

    // ---- Requests from the browser ----

    public void SomeoneArrived() { lock (gate) changed = true; }

    public void Move(int pieceId, int x, int y)
    {
        lock (gate)
        {
            if (!match.TryMove(match.Turn, pieceId, x, y)) return;
            if (match.Fight is { } fight)
            {
                bool sunAttacks = fight.Attacker.Side == Side.Sun;
                var (sun, night) = sunAttacks ? (fight.Attacker, fight.Defender) : (fight.Defender, fight.Attacker);
                int t = match.Roster.Toughness;
                arena = new Arena(match.FightType(sun), match.FightHealth(sun) * t, match.FightType(night), match.FightHealth(night) * t, Random.Shared.NextDouble() * Math.Tau);
                resultLeft = ResultSeconds;
            }
            changed = true;
        }
    }

    public void Steer(int side, int dx, int dy, bool fire)
    {
        lock (gate)
            if (side is 0 or 1) arena?.Fighters[side].SetInput(dx, dy, fire);
    }

    public void NewGame()
    {
        lock (gate)
        {
            match = new Match(Roster.Load(rosterPath));
            arena = null;
            changed = true;
        }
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
                        if (arena is not null) { StepFight(); stepped = true; }
                    Send(stepped);
                    arena?.Events.Clear(); // each flash is sent once
                }
            }
            catch (Exception e) { log.LogError(e, "Something went wrong in the game clock."); }
        }
    }

    void StepFight()
    {
        if (!arena!.Over) { arena.Step(); return; }
        if ((resultLeft -= Arena.Dt) > 0) return;

        // Round up: a survivor with any strength left always has at least 1 health on the board.
        int Left(Side s) => (int)Math.Ceiling(arena.Fighters[(int)s].Health / (double)match.Roster.Toughness);
        match.FinishFight(Left(match.Fight!.Attacker.Side), Left(match.Fight.Defender.Side));
        arena = null;
        changed = true;
    }

    void Send(bool frame)
    {
        if (!sending.IsCompleted) return;
        if (changed)
        {
            changed = false;
            sending = hub.Clients.All.SendAsync("state", DescribeState());
        }
        else if (frame && arena is not null)
            sending = hub.Clients.All.SendAsync("fight", DescribeFight(arena));
    }

    object DescribeState()
    {
        var r = match.Roster;
        object Army(Army a) => new { a.Name, a.Color, a.Pieces };
        return new
        {
            r.Title,
            armies = new[] { Army(r.Sun), Army(r.Night) },
            turn = (int)match.Turn,
            match.Over,
            winner = (int?)match.Winner,
            message = match.Message,
            match.LastMove,
            power = Match.PowerSquares.Select(p => new[] { p.X, p.Y }).ToArray(),
            pieces = match.Pieces.Select(p => new
            {
                p.Id, side = (int)p.Side, letter = p.Type.Letter, p.X, p.Y, p.Health,
                moves = p.Side == match.Turn && !match.Over && match.Fight is null
                    ? match.LegalMoves(p).Select(m => new[] { m.X, m.Y }).ToArray() : [],
            }).ToArray(),
            fallen = match.Fallen.Select(p => new { side = (int)p.Side, letter = p.Type.Letter }).ToArray(),
            fight = arena is null ? null : DescribeFight(arena),
        };
    }

    static object DescribeFight(Arena a)
    {
        static double R(double v) => Math.Round(v, 1);
        return new
        {
            a.Countdown, time = R(a.Time), a.Over,
            suddenDeath = a.Time >= Arena.SuddenDeathAt,
            fighters = a.Fighters.Select(f => new
            {
                letter = f.Type.Letter, f.Type.Name, attack = f.Type.Attack.Name, f.Health, f.MaxHealth, x = R(f.X), y = R(f.Y), angle = Math.Round(f.Angle, 3),
                ready = Math.Round(1 - f.Cooldown / f.Type.Attack.Cooldown, 2), slowed = f.SlowLeft > 0, dashing = f.DashLeft > 0, shielded = f.ShieldLeft > 0,
            }).ToArray(),
            rocks = a.Rocks.Select(r => new[] { R(r.X), R(r.Y), r.R }).ToArray(),
            shots = a.Shots.Select(s => new { s.Id, s.Owner, x = R(s.X), y = R(s.Y), angle = Math.Round(Math.Atan2(s.Vy, s.Vx), 3), s.Attack.Size, homing = s.Attack.Homing > 0 }).ToArray(),
            waves = a.Waves.Select(w => new { w.Owner, x = R(w.X), y = R(w.Y), r = R(w.R), max = w.Attack.Range }).ToArray(),
            events = a.Events.ToArray(),
        };
    }
}
