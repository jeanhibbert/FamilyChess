# Clash Board

A two-player strategy and battle game for the home network, built from the family game plan.

Want to build it yourselves, one step at a time? Open [LiveBuild/GUIDE.md](LiveBuild/GUIDE.md). This folder's `ClashBoard` is the finished example.

## Play

**On the host PC (the one on the TV):** double-click `Play.bat`. The game opens in the browser.
It needs the .NET 10 SDK. Keep the black window open while you play; Ctrl+C stops the game.

**On the other PCs:** open the address shown in the black window, like `http://192.168.1.20:5000`.

If the other PCs can't connect, check that Windows has your network set to *Private*, then run this once
on the host in PowerShell **as administrator**:

```powershell
New-NetFirewallRule -DisplayName "Clash Board" -Direction Inbound -Protocol TCP -LocalPort 5000 -Profile Private -Action Allow
```

Anyone on the home network can join, so only play on a network you trust.

| | Move | Attack |
|---|---|---|
| Left player, or your own PC | W A S D | Space |
| Right player, or your own PC | Arrow keys | Enter |

Attacks go the way you are facing (the little arrow). One press is one attack. The thin blue bar shows when you can attack again.

## Battles

**Chaos battles.** Every battle gets a random twist:

- **Overdrive:** everything is faster.
- **Orbital strike:** beams fire down from the sky. Get out of the red circles.
- **Zero grip:** you slide.
- **Triple shot:** three shots for the price of one.
- **Ricochet:** shots bounce off walls and blocks.
- **Runaway blocks:** the obstacles charge about.

To turn twists off, change `"chaos"` to `false` in `pieces.json`.

## The armies

Each side has 18 pieces, with strengths and powers inspired by the 1983 classic Archon. The pictures are our own.

| Sun Guard | Power | Night Legion | Power |
|---|---|---|---|
| 7 Knights | Light sword | 7 Goblins | Double light sword |
| 2 Archers | Laser bow | 2 Manticores | Tail blaster: small, quick shots |
| 2 Golems | Slow, heavy photon torpedoes | 2 Trolls | Slow, heavy photon torpedoes |
| 2 Unicorns | Prism laser from the horn | 2 Basilisks | Laser eyes: fast and strong, but easily hurt |
| 2 Valkyries | Fly, laser lance | 2 Banshees | Fly, a sonic boom all around them |
| 1 Djinni | Flies, data vortex | 1 Shapeshifter | Flies, copies whoever it fights and is never left wounded |
| 1 Phoenix | Flies, nova blast, and can't be hurt while it goes off | 1 Dragon | Flies, plasma breath, the strongest of all |
| 1 Wizard | Teleports, plasma balls, spells | 1 Sorceress | Teleports, lightning, spells |

### Spells

While your Wizard or Sorceress is alive and free, spell buttons appear above the board on your turn. Each spell works once per game and uses your turn.
Magic can't touch a power square.

- **Teleport:** send one of your pieces anywhere, even onto an enemy to start a fight.
- **Heal:** make a hurt piece fully healthy.
- **Shift time:** turn day into night, or night into day.
- **Exchange:** swap any two pieces.
- **Summon elemental:** a fire, water, earth or air elemental fights an enemy for you, then vanishes.
- **Revive:** bring a beaten piece back next to your leader.
- **Imprison:** an enemy piece can't move for 6 turns. It can still defend itself.

## Who does what: think of a board game café

| File | Job | In kid-friendly words |
|---|---|---|
| `pieces.json` | Data | The recipe. Every piece's health, speed and attack. |
| `Game/Match.cs` | Board rules | The rule book: where pieces can go and who has won. |
| `Game/Spells.cs` | Spells | The spell book: the seven spells and who they can be used on. |
| `Game/Arena.cs` | Battles | A flip-book: 30 times a second it moves everything a tiny bit and checks what touched what. |
| `GameRoom.cs` | Server | The referee. It has the only real copy of the game. |
| `GameHub.cs` | Network | The letterbox where the browsers post their requests. |
| `wwwroot/game.js` | Browser | Listens to your mouse and keys, and asks the referee. |
| `wwwroot/draw.js` | Browser | The artist. It draws the board the way the referee describes it. |
| `wwwroot/fight.js` | Browser | The special effects team: the arena, lasers, light swords, sparks and shaking. |
| `wwwroot/neon.js` | Browser | The light workshop. Everything that glows is made here. |
| `wwwroot/sprites.js` | Pictures | The sketchbook. Every creature is a list of glowing shapes. |
| `wwwroot/net.js`, `sound.js` | Browser | The telephone line and the sound effects. |
| `Tests/` | Checks | A robot that checks the rules and plays practice fights. |

**The big idea:** your browser never moves a piece. It asks "can I move here?", the referee checks the rule book,
then tells *every* screen what happened. That's why the screens always match and nobody can cheat.

## Things for the boys to change

1. **Tweak a piece.** Open `pieces.json`, change a number, save, press *New game*. If there's a mistake, the game tells you where.
2. **Rename the game.** It's `"title"` in `pieces.json`.
3. **Add your secret piece.** Copy a piece's two lines in `pieces.json`, give it a new letter and name, and change its attack.
   Then swap its letter into the `layout` in place of another piece. It shows its letter until you draw it.
4. **Draw your pieces.** The easy way is squares: add rows of letters to `BLOCKS` in `wwwroot/sprites.js` and they become glowing blocks. Or change the shapes in `CREATURES`, or save a picture as, say, `knight.png` in `ClashBoard/wwwroot/art`.
   To change a whole army, change its `"color"` in `pieces.json`. To change a weapon, change its `"look"`.
5. **Change the battle music.** The tunes are rows of numbers at the bottom of `wwwroot/sound.js`.
6. **Ask Claude for something new**, such as "let the Dragon leave fire on the floor".

To see if a change is fair, let the robot players try it:

```powershell
dotnet run --project Tests -- balance
```

## Decisions the plan left open

- A step is up, down, left or right. Going diagonally costs two steps.
- A power square gives its defender +3 health in a fight. Day and night swap every 6 turns.
- Each board health point is worth 3 in the arena (`toughness`), because fights were over in a few seconds without it.
- After 60 seconds comes sudden death: both fighters lose health until one drops. If both drop together, both pieces are out.
- When a whole game ends, the loser swaps with whoever has been watching longest.
