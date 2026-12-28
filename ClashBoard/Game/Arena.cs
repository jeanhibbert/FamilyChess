namespace ClashBoard.Game;

public sealed class Fighter
{
    public const double Radius = 22;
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
    internal double DashX, DashY, PushX, PushY, GlideX, GlideY;

    int moveX, moveY;
    bool fireHeld;
    double pressLeft;

    /// <summary>One attack per press. A press slightly too early is remembered briefly so the controls feel fair.</summary>
    public void SetInput(int dx, int dy, bool fire)
    {
        moveX = Math.Sign(dx);
        moveY = Math.Sign(dy);
        if (fire && !fireHeld) pressLeft = 0.2;
        fireHeld = fire;
    }

    internal (double X, double Y) Direction()
    {
        double length = moveX != 0 && moveY != 0 ? Math.Sqrt(2) : 1;
        return (moveX / length, moveY / length);
    }

    internal bool TakePress()
    {
        bool ready = pressLeft > 0 && Cooldown <= 0 && DashLeft <= 0;
        if (ready) pressLeft = 0;
        return ready;
    }

    internal void Tick(double dt)
    {
        ShieldLeft = Math.Max(0, ShieldLeft - dt);
        Cooldown = Math.Max(0, Cooldown - dt);
        SlowLeft = Math.Max(0, SlowLeft - dt);
        pressLeft = Math.Max(0, pressLeft - dt);
        PushX *= 0.8;
        PushY *= 0.8;
    }
}

public sealed class Shot
{
    public required int Id { get; init; }
    public required int Owner { get; init; }
    public required Attack Attack { get; init; }
    public double X, Y, Vx, Vy, Left;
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
public enum Twist { None, Turbo, Meteors, Ice, Triple, Bouncy, WildRocks }

public sealed class Meteor
{
    public const double Radius = 62;
    public required double X { get; init; }
    public required double Y { get; init; }
    public double Left = 1.1;
}

/// <summary>One real-time fight, advanced in fixed steps of 1/30 second. Fighter 0 is Sun (left), fighter 1 is Night (right).</summary>
public sealed class Arena
{
    public const double Width = 900, Height = 600, Dt = 1 / 30.0;
    public const double SuddenDeathAt = 60;
    const double AimHelp = 28 * Math.PI / 180;

    public Fighter[] Fighters { get; }
    public (double X, double Y, double R)[] Rocks { get; private set; } = [];
    public List<Shot> Shots { get; } = [];
    public List<Wave> Waves { get; } = [];
    public List<Meteor> Meteors { get; } = [];
    public Twist Twist { get; }
    public List<ArenaEvent> Events { get; } = [];
    public double Countdown { get; private set; } = 3;
    public double Time { get; private set; }
    public bool Over => Fighters.Any(f => f.Health <= 0);

    readonly double phase;
    readonly Random random;
    int nextShotId, suddenDeathHits;
    double nextMeteor = 0.5;

    public Arena(PieceType sun, int sunHealth, PieceType night, int nightHealth, double phase = 0, Twist twist = Twist.None)
    {
        this.phase = phase;
        Twist = twist;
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
        var twists = new List<Twist> { Twist.Turbo, Twist.Meteors, Twist.Ice, Twist.WildRocks };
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
            var (dx, dy) = f.ShieldLeft > 0 ? (0, 0) : f.Direction(); // a shielded fighter stands still
            if (dx != 0 || dy != 0) f.Angle = Math.Atan2(dy, dx);
            double speed = PieceType.Speeds[f.Type.Speed] * (f.SlowLeft > 0 ? 0.5 : 1) * (Twist == Twist.Turbo ? 1.6 : 1);
            // On ice you speed up and slow down gradually, so you slide.
            double grip = Twist == Twist.Ice ? 0.07 : 1;
            f.GlideX += (dx * speed - f.GlideX) * grip;
            f.GlideY += (dy * speed - f.GlideY) * grip;
            vx += f.GlideX;
            vy += f.GlideY;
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

        // Movement only has eight directions, so a nearly-right aim is nudged onto the target.
        double toFoe = Math.Atan2(foe.Y - f.Y, foe.X - f.X);
        if (AngleBetween(f.Angle, toFoe) < AimHelp) f.Angle = toFoe;
        double cos = Math.Cos(f.Angle), sin = Math.Sin(f.Angle);

        switch (a.Kind)
        {
            case "swing":
                Events.Add(new("swing", f.X, f.Y, f.Angle, a.Range + 4, a.Arc * Math.PI / 180, i));
                double gap = Distance(f.X, f.Y, foe.X, foe.Y) - 2 * Fighter.Radius;
                if (gap <= a.Range - Fighter.Radius + 4 && AngleBetween(f.Angle, toFoe) <= a.Arc * Math.PI / 360 && CanSee(f.X, f.Y, foe))
                    Hit(i, a, f.Angle);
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
