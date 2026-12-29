namespace ClashBoard.Game;

public sealed class Fighter
{
    public const double Radius = 17;
    /// <summary>A boost is a short burst of speed for getting out of trouble.</summary>
    public const double BoostSeconds = 0.16, BoostSpeed = 620, BoostEvery = 1.5;
    public required PieceType Type { get; init; }
    public required int MaxHealth { get; init; }
    public int Health { get; set; }
    public double X { get; set; }
    public double Y { get; set; }
    public double Angle { get; set; }
    public double Cooldown { get; set; }
    public double SlowLeft { get; set; }
    public double DashLeft { get; set; }
    public double ShieldLeft { get; set; }
    public double BoostLeft { get; set; }
    /// <summary>Seconds until the next boost is allowed.</summary>
    public double BoostWait { get; set; }
    /// <summary>A light sword is still sweeping: bolts that touch it are sent back.</summary>
    public double GuardLeft { get; set; }
    /// <summary>Where the player is aiming by hand (mouse or first person). Null means "face the way I walk".</summary>
    public double? Aim { get; private set; }
    internal double DashX, DashY, PushX, PushY, GlideX, GlideY, BoostX, BoostY, GuardAngle, WallSafe;

    int moveX, moveY;
    bool fireHeld, boostHeld;
    double pressLeft, boostPress;

    /// <summary>One attack per press. A press slightly too early is remembered briefly so the controls feel fair.</summary>
    public void SetInput(int dx, int dy, bool fire, double? aim = null, bool boost = false)
    {
        moveX = Math.Sign(dx);
        moveY = Math.Sign(dy);
        if (fire && !fireHeld) pressLeft = 0.2;
        fireHeld = fire;
        if (boost && !boostHeld) boostPress = 0.2;
        boostHeld = boost;
        Aim = aim is { } a && double.IsFinite(a) ? Math.IEEERemainder(a, 2 * Math.PI) : null;
    }

    /// <summary>Which way the player wants to go. In first person "up" means forwards, wherever they are looking.</summary>
    internal (double X, double Y) Direction(bool firstPerson)
    {
        double length = moveX != 0 && moveY != 0 ? Math.Sqrt(2) : 1, x = moveX / length, y = moveY / length;
        if (!firstPerson || Aim is not { } a) return (x, y);
        double cos = Math.Cos(a), sin = Math.Sin(a);
        return (-y * cos - x * sin, -y * sin + x * cos);
    }

    internal bool TakePress()
    {
        bool ready = pressLeft > 0 && Cooldown <= 0 && DashLeft <= 0;
        if (ready) pressLeft = 0;
        return ready;
    }

    internal bool TakeBoost()
    {
        bool ready = boostPress > 0 && BoostWait <= 0 && DashLeft <= 0 && ShieldLeft <= 0;
        if (ready) boostPress = 0;
        return ready;
    }

    internal void Tick(double dt)
    {
        ShieldLeft = Math.Max(0, ShieldLeft - dt);
        Cooldown = Math.Max(0, Cooldown - dt);
        SlowLeft = Math.Max(0, SlowLeft - dt);
        BoostWait = Math.Max(0, BoostWait - dt);
        GuardLeft = Math.Max(0, GuardLeft - dt);
        WallSafe = Math.Max(0, WallSafe - dt);
        pressLeft = Math.Max(0, pressLeft - dt);
        boostPress = Math.Max(0, boostPress - dt);
        PushX *= Arena.PushFade;
        PushY *= Arena.PushFade;
    }
}

public sealed class Shot
{
    public required int Id { get; init; }
    public required int Owner { get; set; }
    public required Attack Attack { get; init; }
    public double X, Y, Vx, Vy, Left;
    /// <summary>How far it has gone since it was fired or knocked back.</summary>
    public double Flown;
    public int Bounces;
}

public sealed class Wave
{
    public required int Owner { get; init; }
    public required Attack Attack { get; init; }
    public required double X { get; init; }
    public required double Y { get; init; }
    public double R;
    public bool Reached;
}

public sealed record ArenaEvent(string Kind, double X, double Y, double Angle = 0, double Range = 0, double Arc = 0, int Who = 0, int Amount = 0);

/// <summary>A random extra rule that makes one battle go wild.</summary>
public enum Twist { None, Turbo, Meteors, Ice, Triple, Bouncy, WildRocks, LightWalls }

public sealed class Meteor
{
    public const double Radius = 62;
    public required double X { get; init; }
    public required double Y { get; init; }
    public double Left = 1.1;
}

/// <summary>
/// One real-time fight, advanced in fixed steps of 1/60 second. Fighter 0 is Sun (left), fighter 1 is Night (right).
/// The rules are the same whether the players watch from above or through their fighter's eyes.
/// </summary>
public sealed class Arena
{
    public const double Width = 900, Height = 600, Dt = 1 / 60.0;
    public const double SuddenDeathAt = 60;
    /// <summary>How long a light wall stays, and how new a piece of it must be before it burns.</summary>
    public const double WallSeconds = 2.4, WallDelay = 0.3;
    // Walking only has eight directions, so a nearly-right aim is nudged onto the target. Aiming by hand gets far less help.
    const double AimHelp = 28 * Math.PI / 180, HandAimHelp = 5 * Math.PI / 180;
    // A bolt fired from right beside you is too quick to block: it has to have flown this far first.
    const double GuardSeconds = 0.22, TooCloseToBlock = 90;
    /// <summary>Things that fade a bit every step are written "per 1/30 second", so they feel the same at any step size.</summary>
    static double PerStep(double per30th) => 1 - Math.Pow(1 - per30th, Dt * 30);
    internal static readonly double PushFade = 1 - PerStep(0.2);
    static readonly double Grip = PerStep(0.55), IceGrip = PerStep(0.07);

    public Fighter[] Fighters { get; }
    public (double X, double Y, double R)[] Rocks { get; private set; } = [];
    public List<Shot> Shots { get; } = [];
    public List<Wave> Waves { get; } = [];
    public List<Meteor> Meteors { get; } = [];
    /// <summary>Where each fighter has just been. With the light walls twist, the other fighter's trail burns.</summary>
    public List<(double X, double Y, double Born)>[] Trails { get; } = [[], []];
    public Twist Twist { get; }
    public bool FirstPerson { get; }
    public List<ArenaEvent> Events { get; } = [];
    public double Countdown { get; private set; } = 3;
    public double Time { get; private set; }
    public bool Over => Fighters.Any(f => f.Health <= 0);

    readonly double phase;
    readonly Random random;
    int nextShotId, suddenDeathHits;
    double nextMeteor = 0.5;

    public Arena(PieceType sun, int sunHealth, PieceType night, int nightHealth, double phase = 0, Twist twist = Twist.None, bool firstPerson = false)
    {
        this.phase = phase;
        Twist = twist;
        FirstPerson = firstPerson;
        random = new Random((int)(phase * 1000));
        Fighters =
        [
            new() { Type = sun, Health = sunHealth, MaxHealth = sunHealth, X = 110, Y = Height / 2, Angle = 0 },
            new() { Type = night, Health = nightHealth, MaxHealth = nightHealth, X = Width - 110, Y = Height / 2, Angle = Math.PI },
        ];
        MoveRocks();
    }

    public void Step()
    {
        if (Over) return;
        if (Countdown > 0) { Countdown = Math.Max(0, Countdown - Dt); return; }
        Time += Dt;
        MoveRocks();

        foreach (var f in Fighters) f.Tick(Dt);
        for (int i = 0; i < 2; i++) MoveFighter(i);
        KeepApart();
        for (int i = 0; i < 2; i++) if (Fighters[i].TakePress()) StartAttack(i);
        for (int i = 0; i < 2; i++) CheckDash(i);
        foreach (var s in Shots.ToArray()) MoveShot(s);
        foreach (var w in Waves.ToArray()) MoveWave(w);
        if (Twist == Twist.Meteors) DropMeteors();
        if (Twist == Twist.LightWalls) GrowWalls();

        // After a minute the arena itself hurts both fighters, so nobody can hide forever.
        if (Time >= SuddenDeathAt + suddenDeathHits * 3)
        {
            suddenDeathHits++;
            Hurt(0, suddenDeathHits); // 1, then 2, then 3...
            Hurt(1, suddenDeathHits);
        }
    }

    /// <summary>Picks a twist that makes a difference for these two attacks.</summary>
    public static Twist RandomTwist(PieceType a, PieceType b, Random random)
    {
        var twists = new List<Twist> { Twist.Turbo, Twist.Meteors, Twist.Ice, Twist.WildRocks, Twist.LightWalls };
        if (a.Attack.Kind == "shot" || b.Attack.Kind == "shot") twists.AddRange([Twist.Triple, Twist.Bouncy]);
        return twists[random.Next(twists.Count)];
    }

    void DropMeteors()
    {
        if ((nextMeteor -= Dt) <= 0)
        {
            nextMeteor = 0.55;
            var near = Fighters[random.Next(2)]; // close enough to a fighter to keep them running
            Meteors.Add(new()
            {
                X = Math.Clamp(near.X + (random.NextDouble() - 0.5) * 260, 40, Width - 40),
                Y = Math.Clamp(near.Y + (random.NextDouble() - 0.5) * 260, 40, Height - 40),
            });
        }
        foreach (var m in Meteors.ToArray())
        {
            if ((m.Left -= Dt) > 0) continue;
            Meteors.Remove(m);
            Events.Add(new("boom", m.X, m.Y, Range: Meteor.Radius));
            for (int i = 0; i < 2; i++)
                if (Fighters[i].ShieldLeft <= 0 && Distance(m.X, m.Y, Fighters[i].X, Fighters[i].Y) < Meteor.Radius) Hurt(i, 2);
        }
    }

    /// <summary>Each fighter leaves a wall of light behind. Touching the other fighter's wall burns and throws you back.</summary>
    void GrowWalls()
    {
        for (int i = 0; i < 2; i++)
        {
            var (f, trail) = (Fighters[i], Trails[i]);
            trail.RemoveAll(p => Time - p.Born > WallSeconds);
            if (trail.Count == 0 || Distance(trail[^1].X, trail[^1].Y, f.X, f.Y) > 14) trail.Add((f.X, f.Y, Time));
        }
        for (int i = 0; i < 2; i++)
        {
            var (f, wall) = (Fighters[i], Trails[1 - i]);
            if (f.WallSafe > 0 || f.ShieldLeft > 0) continue;
            for (int n = 1; n < wall.Count; n++)
            {
                var (a, b) = (wall[n - 1], wall[n]);
                // The newest part doesn't count, so fighters can still stand toe to toe.
                if (Time - b.Born < WallDelay || Distance(a.X, a.Y, b.X, b.Y) > 60) continue;
                double dx = b.X - a.X, dy = b.Y - a.Y, t = Math.Clamp(((f.X - a.X) * dx + (f.Y - a.Y) * dy) / Math.Max(0.001, dx * dx + dy * dy), 0, 1);
                double wx = a.X + t * dx, wy = a.Y + t * dy, d = Distance(wx, wy, f.X, f.Y);
                if (d >= Fighter.Radius) continue;
                f.WallSafe = 0.8;
                Hurt(i, 1);
                var (ax, ay) = d > 0.5 ? ((f.X - wx) / d, (f.Y - wy) / d) : (-dy, dx); // straight back off the wall
                double length = Math.Max(0.001, Math.Sqrt(ax * ax + ay * ay));
                f.PushX += ax / length * 420;
                f.PushY += ay / length * 420;
                Events.Add(new("zap", wx, wy, Who: i));
                break;
            }
        }
    }

    void MoveRocks()
    {
        double t = Time * (Twist == Twist.WildRocks ? 2.2 : 0.35) + phase;
        Rocks =
        [
            (450 + 40 * Math.Cos(t), 300 + 60 * Math.Sin(t), 36),
            (300 + 30 * Math.Sin(t), 150 + 45 * Math.Cos(t), 30),
            (600 - 30 * Math.Sin(t), 450 - 45 * Math.Cos(t), 30),
            (300 + 35 * Math.Cos(t * 1.3), 450 + 40 * Math.Sin(t * 1.3), 26),
            (600 - 35 * Math.Cos(t * 1.3), 150 - 40 * Math.Sin(t * 1.3), 26),
        ];
    }

    void MoveFighter(int i)
    {
        var f = Fighters[i];
        double vx = f.PushX, vy = f.PushY;
        if (f.DashLeft > 0)
        {
            f.DashLeft -= Dt;
            vx += f.DashX;
            vy += f.DashY;
        }
        else
        {
            var (dx, dy) = f.ShieldLeft > 0 ? (0, 0) : f.Direction(FirstPerson); // a shielded fighter stands still
            if (f.Aim is { } aim) f.Angle = aim;
            else if (dx != 0 || dy != 0) f.Angle = Math.Atan2(dy, dx);

            if (f.TakeBoost())
            {
                var (bx, by) = dx != 0 || dy != 0 ? (dx, dy) : (Math.Cos(f.Angle), Math.Sin(f.Angle));
                (f.BoostX, f.BoostY) = (bx * Fighter.BoostSpeed, by * Fighter.BoostSpeed);
                f.BoostLeft = Fighter.BoostSeconds;
                f.BoostWait = Fighter.BoostEvery;
                Events.Add(new("boost", f.X, f.Y, Math.Atan2(by, bx), Who: i));
            }
            double speed = PieceType.Speeds[f.Type.Speed] * (f.SlowLeft > 0 ? 0.5 : 1) * (Twist == Twist.Turbo ? 1.6 : 1);
            // A fighter takes a moment to get going and to stop. On ice it takes much longer, so you slide.
            double grip = Twist == Twist.Ice ? IceGrip : Grip;
            f.GlideX += (dx * speed - f.GlideX) * grip;
            f.GlideY += (dy * speed - f.GlideY) * grip;
            if (f.BoostLeft > 0)
            {
                f.BoostLeft -= Dt;
                vx += f.BoostX;
                vy += f.BoostY;
            }
            else
            {
                vx += f.GlideX;
                vy += f.GlideY;
            }
        }
        f.X += vx * Dt;
        f.Y += vy * Dt;

        bool leaping = f.DashLeft > 0 && f.Type.Attack.Jumps;
        if (!leaping)
            foreach (var (rx, ry, r) in Rocks)
                if (PushOut(f, rx, ry, r + Fighter.Radius)) f.DashLeft = 0;
        KeepInside(f);
    }

    static bool PushOut(Fighter f, double cx, double cy, double minimum)
    {
        double dx = f.X - cx, dy = f.Y - cy, d = Math.Sqrt(dx * dx + dy * dy);
        if (d >= minimum) return false;
        if (d < 0.001) (dx, dy, d) = (1, 0, 1);
        f.X = cx + dx / d * minimum;
        f.Y = cy + dy / d * minimum;
        return true;
    }

    static void KeepInside(Fighter f)
    {
        f.X = Math.Clamp(f.X, Fighter.Radius, Width - Fighter.Radius);
        f.Y = Math.Clamp(f.Y, Fighter.Radius, Height - Fighter.Radius);
    }

    void KeepApart()
    {
        var (a, b) = (Fighters[0], Fighters[1]);
        double dx = b.X - a.X, dy = b.Y - a.Y, d = Math.Sqrt(dx * dx + dy * dy), overlap = 2 * Fighter.Radius - d;
        if (overlap <= 0) return;
        if (d < 0.001) (dx, dy, d) = (1, 0, 1);
        a.X -= dx / d * overlap / 2; a.Y -= dy / d * overlap / 2;
        b.X += dx / d * overlap / 2; b.Y += dy / d * overlap / 2;
        KeepInside(a);
        KeepInside(b);
    }

    void StartAttack(int i)
    {
        var (f, foe) = (Fighters[i], Fighters[1 - i]);
        var a = f.Type.Attack;
        f.Cooldown = Twist == Twist.Turbo ? a.Cooldown / 2 : a.Cooldown;
        f.ShieldLeft = a.Shield;

        double toFoe = Math.Atan2(foe.Y - f.Y, foe.X - f.X);
        if (AngleBetween(f.Angle, toFoe) < (f.Aim is null ? AimHelp : HandAimHelp)) f.Angle = toFoe;
        double cos = Math.Cos(f.Angle), sin = Math.Sin(f.Angle);

        switch (a.Kind)
        {
            case "swing":
                Events.Add(new("swing", f.X, f.Y, f.Angle, a.Range + 4, a.Arc * Math.PI / 180, i));
                double gap = Distance(f.X, f.Y, foe.X, foe.Y) - 2 * Fighter.Radius;
                if (gap <= a.Range - Fighter.Radius + 4 && AngleBetween(f.Angle, toFoe) <= a.Arc * Math.PI / 360 && CanSee(f.X, f.Y, foe))
                    Hit(i, a, f.Angle);
                // The blade keeps sweeping for a moment. Any bolt it meets goes back the way the fighter is facing.
                f.GuardLeft = GuardSeconds;
                f.GuardAngle = f.Angle;
                foreach (var s in Shots.Where(s => s.Owner != i)) TryDeflect(s, f, i);
                break;
            case "shot":
                Events.Add(new("shot", f.X, f.Y, f.Angle, Who: i));
                foreach (double spread in Twist == Twist.Triple ? new[] { 0, -0.3, 0.3 } : [0])
                    Shots.Add(new()
                    {
                        Id = ++nextShotId, Owner = i, Attack = a, X = f.X, Y = f.Y, Left = Twist == Twist.Bouncy ? a.Range * 2 : a.Range,
                        Vx = Math.Cos(f.Angle + spread) * a.Speed, Vy = Math.Sin(f.Angle + spread) * a.Speed,
                        Bounces = a.Bounces + (Twist == Twist.Bouncy ? 4 : 0),
                    });
                break;
            case "dash":
                Events.Add(new("dash", f.X, f.Y, f.Angle, Who: i));
                f.DashLeft = a.Range / a.Speed;
                (f.DashX, f.DashY) = (cos * a.Speed, sin * a.Speed);
                break;
            case "wave":
                Events.Add(new("wave", f.X, f.Y, Who: i));
                Waves.Add(new() { Owner = i, Attack = a, X = f.X, Y = f.Y });
                break;
        }
    }

    /// <summary>Returns true if the fighter's sweeping light sword caught the shot and sent it back.</summary>
    bool TryDeflect(Shot s, Fighter f, int who)
    {
        var a = f.Type.Attack;
        if (f.GuardLeft <= 0 || a.Kind != "swing" || s.Flown < TooCloseToBlock) return false;
        if (Distance(f.X, f.Y, s.X, s.Y) > a.Range + s.Attack.Size) return false;
        if (AngleBetween(f.GuardAngle, Math.Atan2(s.Y - f.Y, s.X - f.X)) > a.Arc * Math.PI / 360) return false;
        s.Owner = who;
        (s.Vx, s.Vy) = (Math.Cos(f.GuardAngle) * s.Attack.Speed, Math.Sin(f.GuardAngle) * s.Attack.Speed);
        s.Left = s.Attack.Range;
        s.Flown = 0;
        Events.Add(new("deflect", s.X, s.Y, f.GuardAngle, Who: who));
        return true;
    }

    void CheckDash(int i)
    {
        var (f, foe) = (Fighters[i], Fighters[1 - i]);
        if (f.DashLeft <= 0 || Distance(f.X, f.Y, foe.X, foe.Y) > 2 * Fighter.Radius + 8) return;
        f.DashLeft = 0;
        Hit(i, f.Type.Attack, Math.Atan2(foe.Y - f.Y, foe.X - f.X), knock: 520);
    }

    void MoveShot(Shot s)
    {
        var foe = Fighters[1 - s.Owner];
        double speed = s.Attack.Speed;
        if (s.Attack.Homing > 0)
        {
            double now = Math.Atan2(s.Vy, s.Vx), want = Math.Atan2(foe.Y - s.Y, foe.X - s.X);
            double turn = Math.IEEERemainder(want - now, 2 * Math.PI), most = s.Attack.Homing * Math.PI / 180 * Dt;
            now += Math.Clamp(turn, -most, most);
            (s.Vx, s.Vy) = (Math.Cos(now) * speed, Math.Sin(now) * speed);
        }

        // Small sub-steps, so a fast shot can't skip over a rock or a fighter.
        int parts = (int)Math.Ceiling(speed * Dt / 8);
        for (int n = 0; n < parts; n++)
        {
            s.X += s.Vx * Dt / parts;
            s.Y += s.Vy * Dt / parts;
            s.Left -= speed * Dt / parts;
            s.Flown += speed * Dt / parts;

            if (TryDeflect(s, foe, 1 - s.Owner)) return;
            if (Distance(s.X, s.Y, foe.X, foe.Y) <= Fighter.Radius + s.Attack.Size)
            {
                Hit(s.Owner, s.Attack, Math.Atan2(s.Vy, s.Vx));
                Shots.Remove(s);
                return;
            }
            if (s.Left <= 0 || BlockShot(s))
            {
                Events.Add(new("fizzle", s.X, s.Y));
                Shots.Remove(s);
                return;
            }
        }
    }

    /// <summary>Returns true if the shot is stopped. Bouncing shots are turned round instead, until they run out.</summary>
    bool BlockShot(Shot s)
    {
        double nx = s.X < 0 ? 1 : s.X > Width ? -1 : 0, ny = s.Y < 0 ? 1 : s.Y > Height ? -1 : 0;
        foreach (var (rx, ry, r) in Rocks)
        {
            double d = Distance(s.X, s.Y, rx, ry);
            if (d < r + s.Attack.Size * 0.5 && d > 0.001) (nx, ny) = ((s.X - rx) / d, (s.Y - ry) / d);
        }
        double along = s.Vx * nx + s.Vy * ny;
        if (along >= 0) return false; // touching nothing, or already heading away
        if (s.Bounces-- <= 0) return true;
        double n2 = nx * nx + ny * ny;
        s.Vx -= 2 * along * nx / n2;
        s.Vy -= 2 * along * ny / n2;
        Events.Add(new("bounce", s.X, s.Y));
        return false;
    }

    void MoveWave(Wave w)
    {
        w.R += w.Attack.Speed * Dt;
        var foe = Fighters[1 - w.Owner];
        double d = Distance(w.X, w.Y, foe.X, foe.Y);
        if (!w.Reached && w.R >= d - Fighter.Radius)
        {
            w.Reached = true; // it passes each fighter once; a rock in the way is safe cover
            if (CanSee(w.X, w.Y, foe)) Hit(w.Owner, w.Attack, Math.Atan2(foe.Y - w.Y, foe.X - w.X), knock: 300);
        }
        if (w.R >= w.Attack.Range) Waves.Remove(w);
    }

    void Hit(int attacker, Attack a, double angle, double knock = 160)
    {
        var (f, foe) = (Fighters[attacker], Fighters[1 - attacker]);
        if (foe.ShieldLeft > 0) { Events.Add(new("bounce", foe.X, foe.Y)); return; }
        Hurt(1 - attacker, a.Damage);
        foe.PushX += Math.Cos(angle) * knock;
        foe.PushY += Math.Sin(angle) * knock;
        foe.SlowLeft = Math.Max(foe.SlowLeft, a.Slow);
        if (a.Drain > 0 && f.Health > 0) f.Health = Math.Min(f.MaxHealth, f.Health + a.Drain);
    }

    void Hurt(int who, int amount)
    {
        var f = Fighters[who];
        f.Health = Math.Max(0, f.Health - amount);
        Events.Add(new("hit", f.X, f.Y, Who: who, Amount: amount));
    }

    bool CanSee(double x, double y, Fighter foe)
    {
        double dx = foe.X - x, dy = foe.Y - y, length2 = Math.Max(0.001, dx * dx + dy * dy);
        return !Rocks.Any(r =>
        {
            double t = Math.Clamp(((r.X - x) * dx + (r.Y - y) * dy) / length2, 0, 1);
            return Distance(x + t * dx, y + t * dy, r.X, r.Y) < r.R;
        });
    }

    static double Distance(double ax, double ay, double bx, double by) => Math.Sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
    static double AngleBetween(double a, double b) => Math.Abs(Math.IEEERemainder(a - b, 2 * Math.PI));
}
