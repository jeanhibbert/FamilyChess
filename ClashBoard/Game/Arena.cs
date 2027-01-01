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
    /// <summary>A swing takes a moment to land. Until this runs out it can still be met by the other fighter's sword.</summary>
    public double SwingLeft { get; set; }
    /// <summary>A shell of light: nothing gets through, shots bounce off, and the fighter can still move.</summary>
    public double BubbleLeft { get; set; }
    /// <summary>Held still: can't move, attack or use powers.</summary>
    public double FrozenLeft { get; set; }
    /// <summary>Just teleported: for a moment everything passes straight through.</summary>
    public double GhostLeft { get; set; }
    /// <summary>Seconds until each power can be used again.</summary>
    public double[] PowerWait { get; } = new double[2];
    /// <summary>The light sword has been thrown and isn't back yet.</summary>
    public bool Disarmed { get; internal set; }
    /// <summary>Where the player is aiming by hand (mouse or first person). Null means "face the way I walk".</summary>
    public double? Aim { get; private set; }
    internal double DashX, DashY, PushX, PushY, GlideX, GlideY, BoostX, BoostY, GuardAngle, WallSafe, FreezeSafe, SlamLeft;

    int moveX, moveY, powersHeld;
    bool fireHeld, boostHeld;
    double pressLeft, boostPress;
    readonly double[] powerPress = new double[2];

    /// <summary>
    /// Holding the attack button keeps attacking. A press slightly too early is remembered briefly so the controls feel fair.
    /// powers is one bit for each power button: 1 for the first, 2 for the second. A power needs a fresh press every time.
    /// </summary>
    public void SetInput(int dx, int dy, bool fire, double? aim = null, bool boost = false, int powers = 0)
    {
        moveX = Math.Sign(dx);
        moveY = Math.Sign(dy);
        if (fire && !fireHeld) pressLeft = 0.2;
        fireHeld = fire;
        if (boost && !boostHeld) boostPress = 0.2;
        boostHeld = boost;
        for (int n = 0; n < 2; n++)
            if ((powers >> n & 1) == 1 && (powersHeld >> n & 1) == 0) powerPress[n] = 0.25;
        powersHeld = powers & 3;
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

    internal bool CanAct => FrozenLeft <= 0 && DashLeft <= 0;
    /// <summary>Nothing can hurt the fighter right now.</summary>
    internal bool Safe => ShieldLeft > 0 || BubbleLeft > 0 || GhostLeft > 0;

    internal bool TakePress()
    {
        bool ready = (pressLeft > 0 || fireHeld) && Cooldown <= 0 && CanAct && !Disarmed;
        if (ready) pressLeft = 0;
        return ready;
    }

    internal bool TakeBoost()
    {
        bool ready = boostPress > 0 && BoostWait <= 0 && CanAct && ShieldLeft <= 0;
        if (ready) boostPress = 0;
        return ready;
    }

    internal bool TakePower(int n)
    {
        bool ready = n < Type.Powers.Length && powerPress[n] > 0 && PowerWait[n] <= 0 && CanAct;
        if (ready) powerPress[n] = 0;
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
        BubbleLeft = Math.Max(0, BubbleLeft - dt);
        FrozenLeft = Math.Max(0, FrozenLeft - dt);
        GhostLeft = Math.Max(0, GhostLeft - dt);
        FreezeSafe = Math.Max(0, FreezeSafe - dt);
        SlamLeft = Math.Max(0, SlamLeft - dt);
        pressLeft = Math.Max(0, pressLeft - dt);
        boostPress = Math.Max(0, boostPress - dt);
        for (int n = 0; n < 2; n++)
        {
            PowerWait[n] = Math.Max(0, PowerWait[n] - dt);
            powerPress[n] = Math.Max(0, powerPress[n] - dt);
        }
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
    /// <summary>A thrown light sword: it cuts through whatever it meets, then flies back to its owner's hand.</summary>
    public bool Returns, Back, Struck;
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

/// <summary>Something for the browsers to show or play. ToX and ToY are the far end, for things that go from one place to another.</summary>
public sealed record ArenaEvent(string Kind, double X, double Y, double Angle = 0, double Range = 0, double Arc = 0, int Who = 0, int Amount = 0, double ToX = 0, double ToY = 0);

/// <summary>A random extra rule that makes one battle go wild.</summary>
public enum Twist { None, Turbo, Meteors, Ice, Triple, Bouncy, WildRocks, LightWalls }

public sealed class Meteor
{
    public const double Radius = 62;
    public required double X { get; init; }
    public required double Y { get; init; }
    public double Left = 1.1, Fuse = 1.1, R = Radius;
    public int Damage = 2;
    /// <summary>Who called it down. They are safe from it. -1 means it falls on everyone.</summary>
    public int Owner = -1;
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
    // A sword lands a moment after the swing starts. Two swords swung inside that moment clash, and both fighters are thrown back.
    public const double SwingDelay = 0.12;
    const double ClashRest = 0.3, ClashThrow = 55;
    // Powers.
    const double BubbleRadius = 34, GhostSeconds = 0.3, BehindGap = 2 * Fighter.Radius + 22, PushThrow = 210, SlamSeconds = 0.5, FreezeRest = 2.5;
    const int SlamDamage = 2;
    /// <summary>Things that fade a bit every step are written "per 1/30 second", so they feel the same at any step size.</summary>
    static double PerStep(double per30th) => 1 - Math.Pow(1 - per30th, Dt * 30);
    internal static readonly double PushFade = 1 - PerStep(0.2);
    /// <summary>How far a shove carries a fighter for each unit of speed it starts with.</summary>
    static readonly double Carry = Dt * PushFade / (1 - PushFade);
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
        // Powers start partly charged, so a battle opens with ordinary weapons.
        foreach (var f in Fighters)
            for (int n = 0; n < f.Type.Powers.Length; n++) f.PowerWait[n] = f.Type.Powers[n].Cooldown * 0.4;
        MoveRocks();
    }

    public void Step()
    {
        if (Over) return;
        if (Countdown > 0) { Countdown = Math.Max(0, Countdown - Dt); return; }
        Time += Dt;
        MoveRocks();

        foreach (var f in Fighters) f.Tick(Dt);
        for (int i = 0; i < 2; i++) Fighters[i].Disarmed = Shots.Any(s => s.Returns && s.Owner == i);
        for (int i = 0; i < 2; i++) MoveFighter(i);
        KeepApart();
        for (int i = 0; i < 2; i++) if (Fighters[i].TakePress()) StartAttack(i);
        for (int i = 0; i < 2; i++)
            for (int n = 0; n < 2; n++) if (Fighters[i].TakePower(n)) UsePower(i, n);
        LandSwings();
        for (int i = 0; i < 2; i++) CheckDash(i);
        // A frozen fighter's shots hang in the air with it.
        foreach (var s in Shots.ToArray()) if (Fighters[s.Owner].FrozenLeft <= 0) MoveShot(s);
        foreach (var w in Waves.ToArray()) MoveWave(w);
        if (Twist == Twist.Meteors) AimMeteors();
        LandMeteors();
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

    void AimMeteors()
    {
        if ((nextMeteor -= Dt) > 0) return;
        nextMeteor = 0.55;
        var near = Fighters[random.Next(2)]; // close enough to a fighter to keep them running
        Meteors.Add(new()
        {
            X = Math.Clamp(near.X + (random.NextDouble() - 0.5) * 260, 40, Width - 40),
            Y = Math.Clamp(near.Y + (random.NextDouble() - 0.5) * 260, 40, Height - 40),
        });
    }

    /// <summary>Strikes from the sky: the orbital strike twist, and storms called down by a power.</summary>
    void LandMeteors()
    {
        foreach (var m in Meteors.ToArray())
        {
            if ((m.Left -= Dt) > 0) continue;
            Meteors.Remove(m);
            Events.Add(new(m.Owner < 0 ? "boom" : "strike", m.X, m.Y, Range: m.R, Who: Math.Max(0, m.Owner)));
            for (int i = 0; i < 2; i++)
                if (i != m.Owner && !Fighters[i].Safe && Distance(m.X, m.Y, Fighters[i].X, Fighters[i].Y) < m.R)
                    Hurt(i, m.Owner < 0 ? m.Damage : Math.Max(1, m.Damage - Fighters[i].Type.Armor));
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
        if (f.FrozenLeft > 0) (f.GlideX, f.GlideY, f.BoostLeft) = (0, 0, 0); // held still, though a shove still moves it
        else if (f.DashLeft > 0)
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

        bool leaping = f.DashLeft > 0 && f.Type.Attack.Jumps, stopped = false;
        if (!leaping)
            foreach (var (rx, ry, r) in Rocks)
                if (PushOut(f, rx, ry, r + Fighter.Radius)) { f.DashLeft = 0; stopped = true; }
        var (wasX, wasY) = (f.X, f.Y);
        KeepInside(f);
        stopped |= f.X != wasX || f.Y != wasY;
        // Thrown hard into a wall or a pillar: that hurts too.
        if (stopped && f.SlamLeft > 0)
        {
            f.SlamLeft = 0;
            (f.PushX, f.PushY) = (0, 0);
            Events.Add(new("slam", f.X, f.Y, Who: i));
            Hurt(i, Math.Max(1, SlamDamage - f.Type.Armor));
        }
    }

    /// <summary>Puts a fighter that has just jumped somewhere on a spot it is allowed to stand.</summary>
    void Settle(Fighter f)
    {
        KeepInside(f);
        for (int n = 0; n < 3; n++)
            foreach (var (rx, ry, r) in Rocks) PushOut(f, rx, ry, r + Fighter.Radius);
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
                f.SwingLeft = SwingDelay; // LandSwings finishes it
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

    /// <summary>Would a sword swung by f along this angle reach the other fighter?</summary>
    bool Reaches(Fighter f, Fighter foe, Attack a, double angle)
    {
        // A little further than the blade looks, because the enemy has had a moment to step back.
        double gap = Distance(f.X, f.Y, foe.X, foe.Y) - 2 * Fighter.Radius;
        return gap <= a.Range - Fighter.Radius + 14 && AngleBetween(angle, Math.Atan2(foe.Y - f.Y, foe.X - f.X)) <= a.Arc * Math.PI / 360 && CanSee(f.X, f.Y, foe);
    }

    /// <summary>Swings that began a moment ago arrive. If the other fighter's sword is sweeping back at the same time, the blades meet instead.</summary>
    void LandSwings()
    {
        for (int i = 0; i < 2; i++)
        {
            var (f, foe) = (Fighters[i], Fighters[1 - i]);
            if (f.SwingLeft <= 0 || (f.SwingLeft -= Dt) > 0) continue;
            f.SwingLeft = 0;
            var (mine, theirs) = (f.Type.Attack, foe.Type.Attack);
            if (!Reaches(f, foe, mine, f.GuardAngle)) continue;
            if (theirs.Kind == "swing" && foe.GuardLeft > 0 && Reaches(foe, f, theirs, foe.GuardAngle)) Clash();
            else Hit(i, mine, f.GuardAngle);
        }
    }

    void Clash()
    {
        var (a, b) = (Fighters[0], Fighters[1]);
        double angle = Math.Atan2(b.Y - a.Y, b.X - a.X), speed = ClashThrow / Carry;
        a.SwingLeft = b.SwingLeft = 0; // neither blade gets through
        a.Cooldown = b.Cooldown = ClashRest; // and both can go again quickly
        a.PushX -= Math.Cos(angle) * speed; a.PushY -= Math.Sin(angle) * speed;
        b.PushX += Math.Cos(angle) * speed; b.PushY += Math.Sin(angle) * speed;
        Events.Add(new("clash", (a.X + b.X) / 2, (a.Y + b.Y) / 2, angle));
    }

    /// <summary>Returns true if the fighter's sweeping light sword or shell of light caught the shot and sent it back.</summary>
    bool TryDeflect(Shot s, Fighter f, int who)
    {
        if (s.Returns) return false; // a thrown sword can't be knocked away
        double far = Distance(f.X, f.Y, s.X, s.Y), away = Math.Atan2(s.Y - f.Y, s.X - f.X);
        if (f.BubbleLeft > 0 && far <= BubbleRadius + s.Attack.Size) { TurnShot(s, who, away); return true; }
        var a = f.Type.Attack;
        if (f.GuardLeft <= 0 || a.Kind != "swing" || s.Flown < TooCloseToBlock) return false;
        if (far > a.Range + s.Attack.Size || AngleBetween(f.GuardAngle, away) > a.Arc * Math.PI / 360) return false;
        TurnShot(s, who, f.GuardAngle);
        return true;
    }

    /// <summary>The shot changes sides and flies off along the angle, as good as new.</summary>
    void TurnShot(Shot s, int who, double angle)
    {
        s.Owner = who;
        (s.Vx, s.Vy) = (Math.Cos(angle) * s.Attack.Speed, Math.Sin(angle) * s.Attack.Speed);
        s.Left = s.Attack.Range;
        s.Flown = 0;
        Events.Add(new("deflect", s.X, s.Y, angle, Who: who));
    }

    // ---- Powers ----

    void UsePower(int i, int n)
    {
        var (f, foe) = (Fighters[i], Fighters[1 - i]);
        var p = f.Type.Powers[n];
        f.PowerWait[n] = Twist == Twist.Turbo ? p.Cooldown / 2 : p.Cooldown;
        double toFoe = Math.Atan2(foe.Y - f.Y, foe.X - f.X), far = Distance(f.X, f.Y, foe.X, foe.Y);
        bool near = far <= p.Range + Fighter.Radius;

        switch (p.Kind)
        {
            case "blink": // vanish and appear somewhere else
                var (fromX, fromY) = (f.X, f.Y);
                if (p.Behind)
                {
                    (f.X, f.Y) = (foe.X - Math.Cos(foe.Angle) * BehindGap, foe.Y - Math.Sin(foe.Angle) * BehindGap);
                    Settle(f);
                    f.Angle = Math.Atan2(foe.Y - f.Y, foe.X - f.X);
                }
                else
                {
                    var (dx, dy) = f.Direction(FirstPerson);
                    if (dx == 0 && dy == 0) (dx, dy) = (Math.Cos(f.Angle), Math.Sin(f.Angle));
                    (f.X, f.Y) = (f.X + dx * p.Range, f.Y + dy * p.Range);
                    Settle(f);
                }
                f.GhostLeft = GhostSeconds;
                (f.PushX, f.PushY) = (0, 0);
                // Amount 1 tells a first-person browser to turn and face the way the fighter now faces.
                Events.Add(new("blink", fromX, fromY, f.Angle, Who: i, Amount: p.Behind ? 1 : 0, ToX: f.X, ToY: f.Y));
                break;

            case "bolt": // lightning from the hands: it arrives at once, so it can't be dodged, only hidden from
                bool struck = near && AngleBetween(f.Angle, toFoe) <= (f.Aim is null ? 2 * AimHelp : 3 * HandAimHelp) && CanSee(f.X, f.Y, foe);
                var (endX, endY) = struck ? (foe.X, foe.Y) : EndOfRay(f.X, f.Y, f.Angle, p.Range);
                Events.Add(new("bolt", f.X, f.Y, struck ? toFoe : f.Angle, Who: i, Amount: struck ? 1 : 0, ToX: endX, ToY: endY));
                if (struck && Strike(i, p.Damage, toFoe, 240)) foe.SlowLeft = Math.Max(foe.SlowLeft, p.Seconds);
                break;

            case "push": // a blast that throws back the enemy and every shot near by
                Events.Add(new("push", f.X, f.Y, Range: p.Range, Who: i));
                foreach (var s in Shots.Where(s => s.Owner != i && !s.Returns && Distance(f.X, f.Y, s.X, s.Y) <= p.Range))
                    TurnShot(s, i, Math.Atan2(s.Y - f.Y, s.X - f.X));
                if (near && CanSee(f.X, f.Y, foe) && Strike(i, p.Damage, toFoe, PushThrow / Carry)) foe.SlamLeft = SlamSeconds;
                break;

            case "pull": // drags the enemy over and holds it for a moment
                bool caught = near && !foe.Safe && CanSee(f.X, f.Y, foe);
                Events.Add(new("pull", f.X, f.Y, toFoe, Who: i, Amount: caught ? 1 : 0, ToX: foe.X, ToY: foe.Y));
                if (!caught) break;
                Strike(i, p.Damage, toFoe, 0);
                double drag = Math.Max(0, far - 2 * Fighter.Radius - 12) / Carry;
                (foe.PushX, foe.PushY) = (-Math.Cos(toFoe) * drag, -Math.Sin(toFoe) * drag);
                Freeze(foe, p.Seconds);
                break;

            case "throw": // the light sword spins out and comes back
                double aim = AngleBetween(f.Angle, toFoe) < (f.Aim is null ? AimHelp : HandAimHelp) ? toFoe : f.Angle;
                Events.Add(new("throw", f.X, f.Y, aim, Who: i));
                Shots.Add(new()
                {
                    Id = ++nextShotId, Owner = i, Returns = true, X = f.X, Y = f.Y, Left = p.Range,
                    Vx = Math.Cos(aim) * p.Speed, Vy = Math.Sin(aim) * p.Speed,
                    Attack = new() { Name = p.Name, Kind = "shot", Damage = p.Damage, Cooldown = p.Cooldown, Range = p.Range, Speed = p.Speed, Size = 14, Look = "blade" },
                });
                f.Disarmed = true;
                break;

            case "shield":
                f.BubbleLeft = p.Seconds;
                Events.Add(new("bubble", f.X, f.Y, Who: i));
                break;

            case "heal":
                int gain = Math.Min(p.Heals, f.MaxHealth - f.Health);
                f.Health += gain;
                Events.Add(new("heal", f.X, f.Y, Who: i, Amount: gain));
                break;

            case "storm": // the first strike is aimed at the enemy; the rest fall where it might run to
                for (int k = 0; k < p.Count; k++)
                {
                    double wide = k == 0 ? 0 : 150, lead = 0.3 * k, fuse = 0.75 + k * 0.22;
                    Meteors.Add(new()
                    {
                        X = Math.Clamp(foe.X + foe.GlideX * lead + (random.NextDouble() - 0.5) * wide, 30, Width - 30),
                        Y = Math.Clamp(foe.Y + foe.GlideY * lead + (random.NextDouble() - 0.5) * wide, 30, Height - 30),
                        Left = fuse, Fuse = fuse, R = 48, Damage = p.Damage, Owner = i,
                    });
                }
                Events.Add(new("storm", foe.X, foe.Y, Who: i));
                break;

            case "freeze": // stops the enemy, and its shots, where they are
                bool held = near && !foe.Safe && Freeze(foe, p.Seconds);
                Events.Add(new("freeze", foe.X, foe.Y, Who: i, Amount: held ? 1 : 0));
                break;
        }
    }

    /// <summary>A fighter that has just been let go can't be held again straight away.</summary>
    static bool Freeze(Fighter f, double seconds)
    {
        if (f.FreezeSafe > 0) return false;
        f.FrozenLeft = seconds;
        f.FreezeSafe = seconds + FreezeRest;
        (f.DashLeft, f.BoostLeft, f.SwingLeft) = (0, 0, 0);
        return true;
    }

    /// <summary>Where something flying straight would stop: at its range, a wall or a pillar.</summary>
    (double X, double Y) EndOfRay(double x, double y, double angle, double range)
    {
        double cos = Math.Cos(angle), sin = Math.Sin(angle);
        for (double gone = 0; gone < range; gone += 6)
        {
            double nx = x + cos * 6, ny = y + sin * 6;
            if (nx < 0 || nx > Width || ny < 0 || ny > Height || Rocks.Any(r => Distance(nx, ny, r.X, r.Y) < r.R)) break;
            (x, y) = (nx, ny);
        }
        return (x, y);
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
        if (s.Returns) { MoveBlade(s); return; }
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
            if (foe.GhostLeft <= 0 && Distance(s.X, s.Y, foe.X, foe.Y) <= Fighter.Radius + s.Attack.Size)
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

    /// <summary>A thrown light sword flies out, turns at the end of its reach (or at a wall) and homes back to the hand. It can cut once each way.</summary>
    void MoveBlade(Shot s)
    {
        var (owner, foe) = (Fighters[s.Owner], Fighters[1 - s.Owner]);
        double speed = s.Attack.Speed;
        int parts = (int)Math.Ceiling(speed * Dt / 8);
        for (int n = 0; n < parts; n++)
        {
            if (s.Back)
            {
                double dx = owner.X - s.X, dy = owner.Y - s.Y, d = Math.Sqrt(dx * dx + dy * dy);
                if (d <= Fighter.Radius + 8)
                {
                    Shots.Remove(s);
                    Events.Add(new("catch", owner.X, owner.Y, Who: s.Owner));
                    return;
                }
                (s.Vx, s.Vy) = (dx / d * speed, dy / d * speed); // pillars don't stop it on the way home
            }
            s.X += s.Vx * Dt / parts;
            s.Y += s.Vy * Dt / parts;
            if (!s.Back)
            {
                s.Left -= speed * Dt / parts;
                bool blocked = s.X < 0 || s.X > Width || s.Y < 0 || s.Y > Height || Rocks.Any(r => Distance(s.X, s.Y, r.X, r.Y) < r.R);
                if (blocked) Events.Add(new("bounce", s.X, s.Y));
                if (blocked || s.Left <= 0) (s.Back, s.Struck) = (true, false);
            }
            if (!s.Struck && foe.GhostLeft <= 0 && Distance(s.X, s.Y, foe.X, foe.Y) <= Fighter.Radius + s.Attack.Size)
            {
                s.Struck = true;
                Hit(s.Owner, s.Attack, Math.Atan2(s.Vy, s.Vx));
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
        if (!Strike(attacker, a.Damage, angle, knock)) return;
        foe.SlowLeft = Math.Max(foe.SlowLeft, a.Slow);
        if (a.Drain > 0 && f.Health > 0) f.Health = Math.Min(f.MaxHealth, f.Health + a.Drain);
    }

    /// <summary>Hurts the other fighter and shoves it along the angle. Returns false if it was protected. Armour takes the edge off, but never all of it.</summary>
    bool Strike(int attacker, int damage, double angle, double knock)
    {
        var foe = Fighters[1 - attacker];
        if (foe.Safe) { Events.Add(new("bounce", foe.X, foe.Y)); return false; }
        if (damage > 0) Hurt(1 - attacker, Math.Max(1, damage - foe.Type.Armor));
        foe.PushX += Math.Cos(angle) * knock;
        foe.PushY += Math.Sin(angle) * knock;
        return true;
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
