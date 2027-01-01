// Run with: dotnet run --project Tests            (rule checks)
//           dotnet run --project Tests -- balance (also plays bot-vs-bot fights to compare the pieces)
using ClashBoard.Game;

var roster = Roster.Load(Path.Combine(AppContext.BaseDirectory, "pieces.json"));
int failed = 0;
void Test(string name, Func<bool> check)
{
    bool ok;
    try { ok = check(); } catch (Exception e) { ok = false; Console.WriteLine(e); }
    if (!ok) failed++;
    Console.WriteLine($"{(ok ? "ok  " : "FAIL")} {name}");
}
Match Empty() => new(roster, setUp: false);
PieceType Sun(char c) => roster.Sun.Find(c);
PieceType Night(char c) => roster.Night.Find(c);

Test("each side starts with the 18 pieces", () =>
{
    var m = new Match(roster);
    string Count(Side s) => string.Join(",", m.Pieces.Where(p => p.Side == s).GroupBy(p => p.Type.Letter).OrderBy(g => g.Key).Select(g => g.Key + g.Count()));
    return Count(Side.Sun) == "A2,D1,G2,K5,P1,Q1,S1,U2,V2,W1" && Count(Side.Night) == "B2,C1,D1,G5,K1,M2,N2,Q1,S1,T2"
        && m.Pieces.Select(p => (p.X, p.Y)).Distinct().Count() == 36;
});
Test("nobody can reach an enemy on the very first turn", () =>
{
    var m = new Match(roster);
    return m.Pieces.All(p => m.LegalMoves(p).All(s => m.At(s.X, s.Y) is null));
});
Test("ground pieces are blocked, flyers and teleporters are not", () =>
{
    var m = Empty();
    var ranger = m.Add(Side.Sun, 'A', 0, 0); m.Add(Side.Sun, 'K', 1, 0); m.Add(Side.Sun, 'K', 0, 1);
    var m2 = Empty();
    var hawk = m2.Add(Side.Sun, 'P', 0, 0); m2.Add(Side.Sun, 'K', 1, 0); m2.Add(Side.Sun, 'K', 0, 1);
    var m3 = Empty();
    var mage = m3.Add(Side.Sun, 'W', 0, 0); m3.Add(Side.Sun, 'K', 1, 0); m3.Add(Side.Sun, 'K', 0, 1);
    return m.LegalMoves(ranger).Count == 0 && m2.LegalMoves(hawk).Contains((5, 0)) && m3.LegalMoves(mage).Contains((3, 0));
});
Test("ground pieces can attack an enemy but not go past it", () =>
{
    var m = Empty();
    var s = m.Add(Side.Sun, 'K', 0, 0); m.Add(Side.Night, 'G', 1, 0);
    var moves = m.LegalMoves(s);
    return moves.Contains((1, 0)) && !moves.Contains((2, 0));
});
Test("turns alternate and wrong-side or illegal moves are refused", () =>
{
    var m = Empty();
    var s = m.Add(Side.Sun, 'K', 0, 0); var i = m.Add(Side.Night, 'G', 8, 8);
    return !m.TryMove(Side.Night, i.Id, 8, 7) && !m.TryMove(Side.Sun, i.Id, 8, 7) && !m.TryMove(Side.Sun, s.Id, 5, 5)
        && m.TryMove(Side.Sun, s.Id, 0, 1) && m.Turn == Side.Night && !m.TryMove(Side.Sun, s.Id, 0, 2);
});
Test("winner takes the square and keeps the damage; bonus health is lost first", () =>
{
    var m = Empty();
    var s = m.Add(Side.Sun, 'K', 1, 1); var i = m.Add(Side.Night, 'G', 2, 1); m.Add(Side.Night, 'G', 8, 8);
    m.TryMove(Side.Sun, s.Id, 2, 1);
    bool boosted = m.FightHealth(s) == 7 && m.FightHealth(i) == 5; // day: Sun +2
    m.FinishFight(3, 0);
    return boosted && (s.X, s.Y, s.Health) == (2, 1, 3) && m.Fallen.Contains(i);
});
Test("a fight won without using up the bonus leaves normal health", () =>
{
    var m = Empty();
    var s = m.Add(Side.Sun, 'K', 1, 1); m.Add(Side.Night, 'G', 2, 1); m.Add(Side.Night, 'G', 8, 8);
    m.TryMove(Side.Sun, s.Id, 2, 1); m.FinishFight(6, 0);
    return s.Health == 5;
});
Test("only the defender gets the power square bonus", () =>
{
    var m = Empty();
    var s = m.Add(Side.Sun, 'K', 3, 4); var i = m.Add(Side.Night, 'G', 4, 4);
    m.TryMove(Side.Sun, s.Id, 4, 4);
    return m.FightHealth(i) == 8 && m.FightHealth(s) == 7;
});
Test("power squares heal 1 per own turn, never above full", () =>
{
    var m = Empty();
    var s = m.Add(Side.Sun, 'K', 4, 4); var r = m.Add(Side.Sun, 'K', 1, 1); var i = m.Add(Side.Night, 'G', 8, 8);
    s.Health = 4;
    m.TryMove(Side.Sun, r.Id, 1, 2); bool one = s.Health == 5;
    m.TryMove(Side.Night, i.Id, 8, 7); m.TryMove(Side.Sun, r.Id, 1, 1);
    return one && s.Health == 5;
});
Test("day turns to night after 6 turns and back after 12", () =>
{
    var m = Empty();
    var s = m.Add(Side.Sun, 'K', 1, 1); var i = m.Add(Side.Night, 'G', 7, 7);
    var days = new List<bool>();
    for (int n = 0; n < 12; n++)
    {
        days.Add(m.IsDay);
        var p = n % 2 == 0 ? s : i;
        m.TryMove(p.Side, p.Id, p.X, n % 4 < 2 ? p.Y + 1 : p.Y - 1);
    }
    return days.Take(6).All(d => d) && days.Skip(6).All(d => !d) && m.IsDay;
});
Test("holding all five power squares wins", () =>
{
    var m = Empty();
    foreach (var (x, y) in Match.PowerSquares.Skip(1)) m.Add(Side.Sun, 'K', x, y);
    var last = m.Add(Side.Sun, 'K', 3, 4); m.Add(Side.Night, 'G', 7, 7);
    m.TryMove(Side.Sun, last.Id, 4, 4);
    return m.Over && m.Winner == Side.Sun;
});
Test("wiping out the enemy wins; a double knockout of the last pieces is a draw", () =>
{
    var m = Empty();
    var s = m.Add(Side.Sun, 'K', 1, 1); m.Add(Side.Night, 'G', 2, 1);
    m.TryMove(Side.Sun, s.Id, 2, 1); m.FinishFight(0, 2);
    var d = Empty();
    var s2 = d.Add(Side.Sun, 'K', 1, 1); d.Add(Side.Night, 'G', 2, 1);
    d.TryMove(Side.Sun, s2.Id, 2, 1); d.FinishFight(0, 0);
    return m.Over && m.Winner == Side.Night && d.Over && d.Winner is null;
});
Test("the shapeshifter fights as its opponent and turns back unhurt", () =>
{
    var m = Empty();
    var golem = m.Add(Side.Sun, 'G', 1, 1); m.Add(Side.Sun, 'K', 0, 8); var shifter = m.Add(Side.Night, 'S', 2, 1);
    m.TryMove(Side.Sun, golem.Id, 2, 1);
    bool copied = m.FightType(shifter).Name == "Golem" && m.FightHealth(shifter) == 15 && m.FightType(golem).Name == "Golem";
    m.FinishFight(0, 2);
    return copied && shifter.Health == 10 && (shifter.X, shifter.Y) == (2, 1);
});
Test("the phoenix can't be hurt while it explodes", () =>
{
    var a = new Arena(Sun('P'), 36, Night('M'), 24);
    while (a.Countdown > 0) a.Step();
    a.Fighters[1].X = a.Fighters[0].X + 90; a.Fighters[1].Y = a.Fighters[0].Y;
    a.Fighters[1].SetInput(-1, 0, false); a.Fighters[1].SetInput(0, 0, true); a.Fighters[0].SetInput(0, 0, true);
    for (double t = 0; t < 0.6; t += Arena.Dt) a.Step();
    return a.Fighters[0].Health == 36 && a.Fighters[1].Health < 24;
});

// ---- Spells ----
(Match M, Piece Wizard, Piece Knight, Piece Goblin, Piece Sorceress) Magic()
{
    var m = Empty();
    return (m, m.Add(Side.Sun, 'W', 1, 1), m.Add(Side.Sun, 'K', 2, 5), m.Add(Side.Night, 'G', 6, 5), m.Add(Side.Night, 'C', 7, 7));
}
Test("teleport moves a piece anywhere, once, but not onto a power square", () =>
{
    var (m, w, k, g, c) = Magic();
    bool refused = !m.TryCast(Side.Sun, "teleport", k.Id, 4, 4) && !m.TryCast(Side.Night, "teleport", g.Id, 5, 5) && !m.TryCast(Side.Sun, "teleport", g.Id, 5, 5);
    bool cast = m.TryCast(Side.Sun, "teleport", k.Id, 8, 0) && (k.X, k.Y) == (8, 0) && m.Turn == Side.Night;
    m.TryMove(Side.Night, g.Id, 6, 4);
    return refused && cast && !m.TryCast(Side.Sun, "teleport", k.Id, 3, 3);
});
Test("teleporting onto an enemy starts a fight", () =>
{
    var (m, w, k, g, c) = Magic();
    m.TryCast(Side.Sun, "teleport", k.Id, 6, 5);
    bool fight = m.Fight?.Attacker == k && m.Fight.Defender == g;
    m.FinishFight(4, 0);
    return fight && (k.X, k.Y) == (6, 5) && m.Turn == Side.Night;
});
Test("heal needs a hurt piece and makes it full", () =>
{
    var (m, w, k, g, c) = Magic();
    bool refused = !m.TryCast(Side.Sun, "heal", k.Id, 0, 0);
    k.Health = 1;
    return refused && m.TryCast(Side.Sun, "heal", k.Id, 0, 0) && k.Health == 5;
});
Test("shift time flips day and night for a full 6 turns", () =>
{
    var (m, w, k, g, c) = Magic();
    m.TryMove(Side.Sun, k.Id, 2, 6); m.TryMove(Side.Night, g.Id, 6, 6);
    return m.IsDay && m.TryCast(Side.Sun, "shift", 0, 0, 0) && !m.IsDay && m.TurnsUntilChange == 6 && m.Turn == Side.Night;
});
Test("exchange swaps two pieces, but not a piece with itself", () =>
{
    var (m, w, k, g, c) = Magic();
    return !m.TryCast(Side.Sun, "exchange", k.Id, 2, 5) && m.TryCast(Side.Sun, "exchange", k.Id, 7, 7) && (k.X, k.Y, c.X, c.Y) == (7, 7, 2, 5);
});
Test("a summoned elemental fights, then vanishes whether it wins or loses", () =>
{
    var (m, w, k, g, c) = Magic();
    m.TryCast(Side.Sun, "summon", g.Id, 0, 0);
    bool fight = m.Fight!.Attacker.Type.Name.EndsWith("Elemental");
    m.FinishFight(5, 0);
    bool won = m.Pieces.Count == 3 && m.Fallen.SequenceEqual([g]) && m.At(6, 5) is null;
    m.TryCast(Side.Night, "summon", k.Id, 0, 0);
    m.FinishFight(0, 2);
    return fight && won && m.Pieces.Count == 3 && k.Health == 2 && m.Fallen.Count == 1;
});
Test("revive brings a beaten piece back next to the leader", () =>
{
    var (m, w, k, g, c) = Magic();
    m.TryCast(Side.Sun, "teleport", k.Id, 6, 5); m.FinishFight(0, 5); m.TryMove(Side.Night, g.Id, 6, 4);
    return !m.TryCast(Side.Sun, "revive", k.Id, 5, 5) && m.TryCast(Side.Sun, "revive", k.Id, 2, 2)
        && (k.X, k.Y, k.Health) == (2, 2, 5) && m.Fallen.Count == 0 && m.Pieces.Contains(k);
});
Test("an imprisoned piece misses three of its turns, then is free", () =>
{
    var (m, w, k, g, c) = Magic();
    m.TryCast(Side.Sun, "imprison", g.Id, 0, 0);
    int missed = 0;
    for (int n = 0; n < 3; n++)
    {
        if (m.LegalMoves(g).Count == 0) missed++;
        m.TryMove(Side.Night, c.Id, 7, n % 2 == 0 ? 6 : 7);
        m.TryMove(Side.Sun, k.Id, 2, n % 2 == 0 ? 6 : 5);
    }
    return missed == 3 && m.Turn == Side.Night && m.LegalMoves(g).Count > 0;
});
Test("a side with only an imprisoned piece is skipped until it's free", () =>
{
    var m = Empty();
    m.Add(Side.Sun, 'W', 1, 1); var k = m.Add(Side.Sun, 'K', 2, 5); var g = m.Add(Side.Night, 'G', 7, 7);
    m.TryCast(Side.Sun, "imprison", g.Id, 0, 0);
    int skips = 0;
    while (m.Turn == Side.Sun && skips < 20) { m.TryMove(Side.Sun, k.Id, 2, skips++ % 2 == 0 ? 6 : 5); }
    return skips == 3 && m.LegalMoves(g).Count > 0;
});
Test("no leader, no spells; power squares are protected from magic", () =>
{
    var (m, w, k, g, c) = Magic();
    (g.X, g.Y) = (4, 4);
    bool guarded = !m.TryCast(Side.Sun, "imprison", g.Id, 0, 0) && !m.TryCast(Side.Sun, "summon", g.Id, 0, 0) && !m.TryCast(Side.Sun, "exchange", k.Id, 4, 4);
    m.Pieces.Remove(w);
    return guarded && m.Spells().Count == 0 && !m.TryCast(Side.Sun, "shift", 0, 0, 0);
});

Test("holding the button keeps attacking, as fast as the weapon allows", () =>
{
    var a = new Arena(Sun('A'), 15, Night('M'), 24);
    while (a.Countdown > 0) a.Step();
    int shots = 0;
    void Run(double seconds, bool fire)
    {
        a.Fighters[0].SetInput(0, 0, fire);
        for (double t = 0; t < seconds; t += Arena.Dt) { a.Events.Clear(); a.Step(); shots += a.Events.Count(e => e.Kind == "shot"); }
    }
    Run(Sun('A').Attack.Cooldown * 2.5, true); bool three = shots == 3; // one straight away, then two more as it recharges
    Run(1, false);
    return three && shots == 3;
});
Test("a fight nobody joins in still ends", () =>
{
    var a = new Arena(Sun('G'), 57, Night('T'), 48);
    int steps = 0;
    while (!a.Over && steps++ < 200 / Arena.Dt) a.Step();
    return a.Over;
});

// ---- Battle moves ----
// y = 560 is a lane along the bottom wall that no pillar ever reaches.
Arena Duel(char sun, char night, Twist twist = Twist.None, bool firstPerson = false)
{
    var a = new Arena(Sun(sun), 15, Night(night), 24, twist: twist, firstPerson: firstPerson);
    while (a.Countdown > 0) a.Step();
    (a.Fighters[0].X, a.Fighters[0].Y, a.Fighters[1].X, a.Fighters[1].Y) = (300, 560, 520, 560);
    return a;
}
void Run(Arena a, double seconds) { for (double t = 0; t < seconds; t += Arena.Dt) a.Step(); }

Test("a light sword swung in time sends a bolt back at the shooter", () =>
{
    var a = Duel('K', 'M');
    a.Fighters[1].SetInput(-1, 0, false); a.Step();
    a.Fighters[1].SetInput(0, 0, true);
    while (a.Shots.Count == 0 || a.Shots[0].X > 380) a.Step();
    a.Fighters[1].SetInput(0, 0, false);
    a.Fighters[0].SetInput(0, 0, true);
    Run(a, 1);
    return a.Events.Any(e => e.Kind == "deflect") && a.Fighters[0].Health == 15 && a.Fighters[1].Health == 23;
});
Test("a bolt nobody swings at still hits", () =>
{
    var a = Duel('K', 'M');
    a.Fighters[1].SetInput(-1, 0, false); a.Step();
    a.Fighters[1].SetInput(0, 0, true); a.Step();
    a.Fighters[1].SetInput(0, 0, false);
    Run(a, 1);
    return a.Fighters[0].Health == 14 && a.Fighters[1].Health == 24;
});
Test("a boost is a burst of speed that has to recharge", () =>
{
    var a = Duel('K', 'M');
    var f = a.Fighters[0];
    f.SetInput(-1, 0, false, boost: true);
    Run(a, 0.2); double first = 300 - f.X;
    f.SetInput(-1, 0, false); a.Step();
    double before = f.X;
    f.SetInput(-1, 0, false, boost: true);
    Run(a, 0.2); double second = before - f.X;
    return first > 90 && second < 45 && f.BoostWait > 0;
});
Test("aiming by hand turns a fighter without moving it", () =>
{
    var a = Duel('A', 'M');
    a.Fighters[0].SetInput(0, 0, false, aim: -1.2);
    Run(a, 0.1);
    a.Fighters[0].SetInput(0, 0, false, aim: double.NaN); // nonsense from a browser is ignored
    return a.Fighters[0].Angle == -1.2 && (a.Fighters[0].X, a.Fighters[0].Y) == (300, 560) && a.Fighters[0].Aim is null;
});
Test("in first person, forwards is wherever the fighter is looking", () =>
{
    var a = Duel('K', 'M', firstPerson: true);
    var f = a.Fighters[0];
    f.X = 100; // the left edge, clear of every pillar
    f.SetInput(0, -1, false, aim: -Math.PI / 2); // looking up the screen, pressing forwards
    Run(a, 0.5);
    bool forwards = f.Y < 500 && Math.Abs(f.X - 100) < 0.01;
    f.SetInput(1, 0, false, aim: -Math.PI / 2); // a step to the right
    double y = f.Y; Run(a, 0.5);
    return forwards && f.X > 140 && Math.Abs(f.Y - y) < 12;
});
Test("with light walls, touching the other fighter's trail burns once and throws you back", () =>
{
    var a = Duel('K', 'M', Twist.LightWalls);
    (a.Fighters[0].X, a.Fighters[0].Y) = (400, 470);
    a.Fighters[1].SetInput(-1, 0, false); Run(a, 1.1);   // Night draws a wall along the bottom lane
    a.Fighters[1].SetInput(0, 0, false);
    a.Fighters[0].SetInput(0, 1, false); Run(a, 0.7);    // Sun walks down into it
    return a.Events.Count(e => e.Kind == "zap") == 1 && a.Fighters[0].Health == 14 && a.Fighters[1].Health == 24 && a.Fighters[0].Y < 560;
});

Test("a light sword lands a moment after the swing starts", () =>
{
    var a = Duel('K', 'G');
    a.Fighters[1].X = 350;
    a.Fighters[0].SetInput(0, 0, true); a.Step();
    bool notYet = a.Fighters[1].Health == 24;
    Run(a, 0.2);
    return notYet && a.Fighters[1].Health == 22;
});
Test("two light swords swung together clash: nobody is hurt and both are thrown back", () =>
{
    var a = Duel('K', 'G');
    a.Fighters[1].X = 350;
    a.Fighters[0].SetInput(0, 0, true); a.Fighters[1].SetInput(0, 0, true);
    Run(a, 0.3);
    return a.Events.Count(e => e.Kind == "clash") == 1 && a.Fighters[0].Health == 15 && a.Fighters[1].Health == 24 && a.Fighters[1].X - a.Fighters[0].X > 110;
});
Test("a sword swung too late doesn't clash: both blows land", () =>
{
    var a = Duel('K', 'G');
    a.Fighters[1].X = 350;
    a.Fighters[0].SetInput(0, 0, true); Run(a, 0.15);
    a.Fighters[1].SetInput(0, 0, true); Run(a, 0.3);
    return !a.Events.Any(e => e.Kind == "clash") && a.Fighters[0].Health == 13 && a.Fighters[1].Health == 22;
});

// ---- Powers ----
// Powers start a battle partly charged. This makes one ready and presses its button.
void Use(Arena a, int who, int power, int dx = 0)
{
    var f = a.Fighters[who];
    f.PowerWait[power] = 0;
    f.SetInput(dx, 0, false);
    f.SetInput(dx, 0, false, powers: 1 << power);
    a.Step();
    f.SetInput(dx, 0, false);
}
double Apart(Arena a) => Math.Abs(a.Fighters[0].X - a.Fighters[1].X) + Math.Abs(a.Fighters[0].Y - a.Fighters[1].Y);

Test("armour takes 1 off every hit, but a hit always hurts", () =>
{
    var sword = Duel('K', 'K'); // a knight's sword does 2, and the Dark King has 1 armour
    sword.Fighters[1].X = 350;
    sword.Fighters[0].SetInput(0, 0, true); Run(sword, 0.2);
    var bow = Duel('A', 'K'); // the laser bow only does 1
    bow.Fighters[0].SetInput(0, 0, true); bow.Step(); bow.Fighters[0].SetInput(0, 0, false); Run(bow, 1);
    return sword.Fighters[1].Health == 23 && bow.Fighters[1].Health == 23;
});
Test("a teleport jumps the way you are going, and never out of the arena", () =>
{
    var a = Duel('W', 'M');
    (a.Fighters[1].X, a.Fighters[1].Y) = (800, 300);
    var f = a.Fighters[0];
    Use(a, 0, 0);
    bool jumped = Math.Abs(f.X - 530) < 1 && f.Y == 560 && a.Events.Any(e => e.Kind == "blink");
    Use(a, 0, 0, dx: -1); Use(a, 0, 0, dx: -1); Use(a, 0, 0, dx: -1);
    return jumped && f.X == Fighter.Radius;
});
Test("shots pass through a fighter that has just teleported", () =>
{
    var a = Duel('W', 'M');
    a.Fighters[1].SetInput(0, 0, true); a.Step(); a.Fighters[1].SetInput(0, 0, false);
    while (a.Shots.Count > 0 && a.Shots[0].X > 345) a.Step();
    Use(a, 0, 0, dx: -1); // jumps away to the left; the bolt is still in the air behind it
    (a.Fighters[0].X, a.Fighters[0].Y) = (300, 560); // put it straight back in the bolt's way
    Run(a, 0.15);
    return a.Fighters[0].Health == 15;
});
Test("a shadow step lands behind the enemy, facing it", () =>
{
    var a = Duel('K', 'Q');
    Use(a, 1, 0);
    var (knight, queen) = (a.Fighters[0], a.Fighters[1]);
    return queen.X < knight.X && Math.Abs(queen.Y - 560) < 1 && knight.X - queen.X < 70 && Math.Abs(queen.Angle) < 0.01
        && a.Events.Any(e => e.Kind == "blink" && e.Amount == 1);
});
Test("lightning from the hands hits at once, but only within reach", () =>
{
    var a = Duel('W', 'M');
    Use(a, 0, 1);
    bool hit = a.Fighters[1].Health == 21 && a.Fighters[1].SlowLeft > 0;
    var far = Duel('W', 'M');
    far.Fighters[1].X = 800;
    Use(far, 0, 1);
    return hit && far.Fighters[1].Health == 24 && far.Events.Any(e => e.Kind == "bolt" && e.Amount == 0);
});
Test("a shock push throws the enemy back, and hitting a wall hurts more", () =>
{
    var a = Duel('Q', 'M');
    a.Fighters[1].X = 400;
    Use(a, 0, 0); Run(a, 0.7);
    bool thrown = a.Fighters[1].Health == 22 && a.Fighters[1].X > 580 && !a.Events.Any(e => e.Kind == "slam");
    var wall = Duel('Q', 'M');
    (wall.Fighters[0].X, wall.Fighters[1].X) = (700, 800);
    Use(wall, 0, 0); Run(wall, 0.7);
    return thrown && wall.Fighters[1].Health == 20 && wall.Events.Count(e => e.Kind == "slam") == 1;
});
Test("a shock push sends the enemy's shots back at it", () =>
{
    var a = Duel('Q', 'M');
    a.Fighters[1].SetInput(0, 0, true); a.Step(); a.Fighters[1].SetInput(0, 0, false);
    while (a.Shots[0].X > 420) a.Step();
    Use(a, 0, 0); Run(a, 1);
    return a.Fighters[0].Health == 15 && a.Fighters[1].Health == 23;
});
Test("the iron grip drags the enemy over and holds it for a moment", () =>
{
    var a = Duel('K', 'K');
    Use(a, 1, 0);
    a.Fighters[0].SetInput(-1, 0, false); // tries to run away
    Run(a, 0.45);
    bool held = Apart(a) < 60 && a.Fighters[0].FrozenLeft > 0 && a.Fighters[0].Health == 12;
    Run(a, 0.7);
    return held && a.Fighters[0].FrozenLeft == 0 && Apart(a) > 100;
});
Test("a thrown light sword cuts on the way out and on the way back, and can't be swung until it returns", () =>
{
    var a = Duel('S', 'M');
    Use(a, 0, 0);
    a.Fighters[0].SetInput(0, 0, true); // holding attack with an empty hand does nothing
    Run(a, 0.5);
    bool away = a.Fighters[0].Disarmed && a.Shots.Count == 1 && !a.Events.Any(e => e.Kind == "swing");
    Run(a, 1.5);
    return away && a.Shots.Count == 0 && a.Fighters[1].Health == 18 && a.Events.Any(e => e.Kind == "catch") && a.Events.Any(e => e.Kind == "swing");
});
Test("shots bounce off the royal guard", () =>
{
    var a = Duel('S', 'M');
    a.Fighters[1].SetInput(0, 0, true); a.Step(); a.Fighters[1].SetInput(0, 0, false);
    Use(a, 0, 1); Run(a, 1.2);
    return a.Fighters[0].Health == 15 && a.Fighters[1].Health == 23;
});
Test("healing light gives health back, but never more than full", () =>
{
    var a = Duel('Q', 'M');
    a.Fighters[0].Health = 5; Use(a, 0, 1);
    bool healed = a.Fighters[0].Health == 11;
    a.Fighters[0].Health = 12;
    Use(a, 0, 1);
    return healed && a.Fighters[0].Health == 15;
});
Test("a sky storm strikes the enemy and never its own caster", () =>
{
    var a = Duel('K', 'C');
    a.Fighters[1].X = 340; // standing right inside her own storm
    Use(a, 1, 1); Run(a, 2.5);
    return a.Fighters[0].Health <= 12 && a.Fighters[1].Health == 24 && a.Meteors.Count == 0 && a.Events.Count(e => e.Kind == "strike") == 6;
});
Test("stasis holds the enemy still, then it can't be held again straight away", () =>
{
    var a = Duel('K', 'Q');
    Use(a, 1, 1);
    a.Fighters[0].SetInput(-1, 0, true);
    Run(a, 1);
    bool still = a.Fighters[0].X == 300 && !a.Events.Any(e => e.Kind == "swing");
    Run(a, 0.6);
    bool free = a.Fighters[0].X < 280;
    Use(a, 1, 1);
    return still && free && a.Fighters[0].FrozenLeft == 0;
});

// ---- Kings and queens on the board ----
Test("friends fight harder beside the Sun King, and enemies are weaker beside the Dark King", () =>
{
    var m = Empty();
    var knight = m.Add(Side.Sun, 'K', 2, 1); var goblin = m.Add(Side.Night, 'G', 3, 1); m.Add(Side.Sun, 'S', 2, 2);
    var far = Empty();
    var k2 = far.Add(Side.Sun, 'K', 2, 1); far.Add(Side.Night, 'G', 3, 1); far.Add(Side.Sun, 'S', 0, 8);
    var dark = Empty();
    var k3 = dark.Add(Side.Sun, 'K', 2, 1); var g3 = dark.Add(Side.Night, 'G', 3, 1); dark.Add(Side.Night, 'K', 4, 2);
    foreach (var (match, piece) in new[] { (m, knight), (far, k2), (dark, k3) }) match.TryMove(Side.Sun, piece.Id, 3, 1);
    // By day a knight has 5 + 2.
    return m.FightHealth(knight) == 9 && m.FightHealth(goblin) == 5 && far.FightHealth(k2) == 7 && dark.FightHealth(k3) == 5 && dark.FightHealth(g3) == 5;
});
Test("a king's courage is for his friends, not himself", () =>
{
    var m = Empty();
    var king = m.Add(Side.Sun, 'S', 2, 1); m.Add(Side.Night, 'G', 3, 1);
    m.TryMove(Side.Sun, king.Id, 3, 1);
    return m.FightHealth(king) == 20;
});
Test("the Sun Queen mends hurt friends beside her after each of her side's turns", () =>
{
    var m = Empty();
    var queen = m.Add(Side.Sun, 'Q', 1, 1); var near = m.Add(Side.Sun, 'K', 2, 2); var far = m.Add(Side.Sun, 'K', 5, 5); var goblin = m.Add(Side.Night, 'G', 8, 8);
    (queen.Health, near.Health, far.Health) = (3, 2, 2);
    m.TryMove(Side.Sun, far.Id, 5, 6); bool one = near.Health == 3;
    m.TryMove(Side.Night, goblin.Id, 8, 7);
    return one && near.Health == 3 && far.Health == 2 && queen.Health == 3;
});
Test("the Dark Queen is back to full health after winning a battle", () =>
{
    var m = Empty();
    var knight = m.Add(Side.Sun, 'K', 1, 1); m.Add(Side.Sun, 'K', 0, 8); var queen = m.Add(Side.Night, 'Q', 3, 1);
    m.TryMove(Side.Sun, knight.Id, 2, 1);
    m.TryMove(Side.Night, queen.Id, 2, 1); m.FinishFight(4, 0);
    return queen.Health == 15 && (queen.X, queen.Y) == (2, 1);
});

var random = new Random(1);
var night = roster.Night.Pieces.Where(p => !p.Copies).ToArray(); // the shapeshifter has no strength of its own to compare
Test("every attack can hit, and fighters stay inside the arena", () =>
{
    bool good = true;
    foreach (var s in roster.Sun.Pieces)
        foreach (var n in night)
        {
            var dealt = new int[2];
            for (int round = 0; round < 10; round++)
            {
                var a = new Arena(s, s.Health * roster.Toughness, n, n.Health * roster.Toughness, random.NextDouble() * 6);
                Play(a, dealt);
                good &= a.Fighters.All(Inside);
            }
            if (dealt.Any(d => d == 0)) { good = false; Console.WriteLine($"     no damage in {s.Name} v {n.Name}: {dealt[0]}/{dealt[1]}"); }
        }
    return good;
});

// ---- Twists ----
Test("every twist gives a battle that works and ends", () =>
{
    var r = new Random(5);
    foreach (var twist in Enum.GetValues<Twist>())
    {
        var times = new List<double>();
        for (int i = 0; i < 60; i++)
        {
            var (s, n) = (roster.Sun.Pieces[r.Next(roster.Sun.Pieces.Length)], night[r.Next(night.Length)]);
            var a = new Arena(s, s.Health * 3, n, n.Health * 3, r.NextDouble() * 6, twist);
            Play(a, new int[2]);
            if (!a.Fighters.All(Inside)) return false;
            times.Add(a.Time);
        }
        Console.WriteLine($"     {twist,-10} middle length {times.Order().ElementAt(30):0}s, longest {times.Max():0}s");
    }
    return true;
});

if (args.Contains("swords"))
{
    foreach (var foe in new[] { 'M', 'N', 'G' })
    {
        int swings = 0, hits = 0, clashes = 0, deflects = 0;
        for (int round = 0; round < 100; round++)
        {
            var a = new Arena(Sun('K'), 15, Night(foe), Night(foe).Health * 3, random.NextDouble() * 6);
            var think = new double[2];
            while (!a.Over) { a.Events.Clear(); Think(a, think); a.Step(); swings += a.Events.Count(e => e.Kind == "swing" && e.Who == 0); hits += a.Events.Count(e => e.Kind == "hit" && e.Who == 1); clashes += a.Events.Count(e => e.Kind == "clash"); deflects += a.Events.Count(e => e.Kind == "deflect"); }
        }
        Console.WriteLine($"Knight v {Night(foe).Name}: {swings} swings, {hits} hits on the enemy, {clashes} clashes, {deflects} deflects");
    }
}
if (args.Contains("balance"))
{
    Console.WriteLine("\nSun win % / median seconds, 100 bot fights each, no bonuses");
    Console.WriteLine(new string(' ', 13) + string.Concat(night.Select(n => n.Name.PadLeft(13))));
    double total = 0;
    foreach (var s in roster.Sun.Pieces)
    {
        Console.Write(s.Name.PadRight(13));
        foreach (var n in night)
        {
            double wins = 0; var times = new List<double>();
            for (int round = 0; round < 100; round++)
            {
                var a = new Arena(s, s.Health * roster.Toughness, n, n.Health * roster.Toughness, random.NextDouble() * 6);
                Play(a, new int[2]);
                wins += a.Fighters[0].Health > 0 ? 1 : a.Fighters[1].Health > 0 ? 0 : 0.5;
                times.Add(a.Time);
            }
            times.Sort(); total += wins;
            Console.Write($"{wins:0}% {times[50]:0}s".PadLeft(13));
        }
        Console.WriteLine();
    }
    Console.WriteLine($"Overall Sun win rate: {total / (roster.Sun.Pieces.Length * night.Length):0}%");
}

Console.WriteLine(failed == 0 ? "\nAll checks passed." : $"\n{failed} check(s) FAILED.");
return failed;

bool Inside(Fighter f) => f.X >= Fighter.Radius && f.X <= Arena.Width - Fighter.Radius && f.Y >= Fighter.Radius && f.Y <= Arena.Height - Fighter.Radius;

// A rough stand-in for a human: short reaction time, imperfect decisions, keeps its preferred distance.
void Play(Arena a, int[] dealt)
{
    var think = new double[2];
    while (!a.Over)
    {
        a.Events.Clear();
        Think(a, think);
        a.Step();
        foreach (var e in a.Events.Where(e => e.Kind == "hit" && a.Time < Arena.SuddenDeathAt)) dealt[1 - e.Who] += e.Amount;
    }
}

void Think(Arena a, double[] think)
{
        if (a.Countdown <= 0)
            for (int i = 0; i < 2; i++)
            {
                if ((think[i] -= Arena.Dt) > 0) continue;
                think[i] = 0.12 + random.NextDouble() * 0.2;
                var (f, foe) = (a.Fighters[i], a.Fighters[1 - i]);
                var at = f.Type.Attack;
                double dx = foe.X - f.X, dy = foe.Y - f.Y, d = Math.Sqrt(dx * dx + dy * dy);
                double reach = at.Kind switch { "swing" => at.Range + 10, "wave" => at.Range - 20, "dash" => at.Range + 20, _ => Math.Min(at.Range, 420) };
                bool ready = f.Cooldown <= 0.1 && d < reach;
                double angle = Math.Atan2(dy, dx);
                if (!ready && random.NextDouble() < 0.6)
                    angle += f.Cooldown > 0.3 && d < 260 ? Math.PI * (0.6 + random.NextDouble() * 0.8) : (random.NextDouble() - 0.5) * 2.4;
                int mx = (int)Math.Round(Math.Cos(angle)), my = (int)Math.Round(Math.Sin(angle));
                // Powers: used when they would do some good, though not always the moment they are ready.
                int powers = 0;
                for (int n = 0; n < f.Type.Powers.Length; n++)
                {
                    var p = f.Type.Powers[n];
                    if (f.PowerWait[n] > 0 || random.NextDouble() < 0.5) continue;
                    bool useful = p.Kind switch
                    {
                        "blink" => p.Behind ? d > 120 : d < 150 && f.Cooldown > 0.3,
                        "bolt" or "throw" => ready && d < p.Range,
                        "push" => d < p.Range,
                        "pull" => d < p.Range && d > 110,
                        "shield" => d < 110 || a.Shots.Any(s => s.Owner != i && Math.Abs(s.X - f.X) + Math.Abs(s.Y - f.Y) < 170),
                        "heal" => f.MaxHealth - f.Health >= p.Heals,
                        "freeze" => d < p.Range,
                        _ => true,
                    };
                    if (useful) powers |= 1 << n;
                }
                f.SetInput(mx, my, false);
                f.SetInput(mx, my, ready && random.NextDouble() < 0.75, powers: powers);
            }
}
