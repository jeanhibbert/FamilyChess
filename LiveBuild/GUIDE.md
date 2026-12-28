# Building Clash Board together

Start with an empty board and finish with the full game, over four sessions of about an hour each.

| Folder | What it is |
|---|---|
| `MyGame` | The empty board you start from. **This is the one you build in.** |
| `Session1-done`, `Session2-done`, `Session3-done` | A working game as it should be after each session. |
| `../ClashBoard` | The finished game, after Session 4. |

## Every time

1. In Claude, open the folder `LiveBuild\MyGame`. Claude reads `CLAUDE.md` and knows to go slowly and explain things.
2. Double-click `MyGame\Play.bat` to run the game. After a change to C# files, close the black window and run it again. For other changes, refresh the page.
3. Swap roles every 15 minutes. **Driver** gives Claude the prompt, **Tester** plays and reports what's broken, **Designer** picks colours, names and looks.

**Stuck, or out of time?** Double-click `CatchUp.bat` and pick a session. It keeps your version in a folder called `MyGame-old1`.

Only one game can run at a time, so close one before starting another.

The prompts are starting points. The boys should change them, because their version doesn't need to match the finished one.

---

## Session 1: the board

**You'll have at the end:** pieces that move in turns, and a "BATTLE!" flash.

**Warm up (5 min).** Run `MyGame` and look at the empty board. Open `wwwroot/game.js`: that short file draws the whole board.
Say it simply: *Claude writes the code, but we decide what to build and check that it works.*

| | Prompt | Then check |
|---|---|---|
| 1 | "Change the board colours to ___ and ___. Show us which line you changed." | Can you find the line and change it yourself? |
| 2 | "Add five power squares: the centre, and the middle of each edge. Make them glow." | Are there exactly five? |
| 3 | "Put pieces on the board as coloured circles with letters. Sun Guard is on the left with 7 Knights, 2 Archers and 2 Golems. Night Legion is on the right with 7 Goblins, 2 Manticores and 2 Trolls. Keep their names and numbers in pieces.json." | Count them. Change a name in `pieces.json`. |
| 4 | "When I click a piece, show where it can move: up to 3 squares, not through other pieces. The server should decide." | Can a piece at the back get out? |
| 5 | "Click a lit-up square to move there. Then it's the other side's turn." | Try to move twice. Try to move the other side's piece. |
| 6 | "When a piece moves onto an enemy, flash BATTLE! in big letters. For now the attacker always wins." | Can you take your own piece? |

**Big idea: the referee.** Your browser doesn't move anything. It asks the server, "can I?", and the server checks the rules.

**Extra challenge:** "When I point at a piece, show its name and health in a little box."

---

## Session 2: the arena

**You'll have at the end:** real fights on one keyboard, and damage that stays with the winner.

| | Prompt | Then check |
|---|---|---|
| 1 | "Instead of the attacker always winning, open a top-down arena with both pieces in it. Left player moves with WASD, right player with the arrow keys. No attacks yet." | Can you leave the arena? |
| 2 | "Add health bars. Space and Enter attack. Give the Knight and Goblin a sword swing that hits whatever is in front of them." | Hold the button down. What happens? |
| 3 | "Add a short wait between attacks, with a little bar showing when you can attack again." | Does it feel too fast or too slow? |
| 4 | "Let Archers and Manticores shoot, and make Golems and Trolls throw slow, heavy boulders." | Can a small piece beat a big one? |
| 5 | "Add five rocks that block shots and drift slowly." | Hide behind one. |
| 6 | "When one reaches zero, the other wins the square and keeps its damage on the board." | Attack a wounded winner. |
| 7 | "Add the rest of the army: ___." (see the list below) | Which one is the strongest? |

Pieces to add, one or two at a time:

- **Sun Guard:** Unicorn (fast bolts), Valkyrie (flies, throws a spear), Djinni (whirlwind), Phoenix (explodes and can't be hurt while it does), Wizard (fireballs).
- **Night Legion:** Basilisk (deadly gaze), Banshee (a scream all around her), Dragon (fire breath), Shapeshifter (copies whoever it fights), Sorceress (lightning).

**Big idea: the flip-book.** Thirty times a second the server moves everything a tiny bit, then checks what touched what.

**Extra challenge:** "Standing on a power square heals 1 health a turn and gives extra health in a fight."

---

## Session 3: play from your own PCs

**You'll have at the end:** each person on their own PC, with the third watching live.

**Before you start (parent):** set the home network to *Private* in Windows. Then run this once on the host PC, in PowerShell **as administrator**:

```powershell
New-NetFirewallRule -DisplayName "Clash Board" -Direction Inbound -Protocol TCP -LocalPort 5000 -Profile Private -Action Allow
```

| | Prompt | Then check |
|---|---|---|
| 1 | "Let other PCs on our home network open the game, and show the address to type in." | Does the board appear on a second PC? |
| 2 | "Ask who's playing. Let people type their name and pick Sun Guard, Night Legion, both sides, or just watch." | Can two people take the same side? |
| 3 | "Only let players move their own side." | Try to cheat! |
| 4 | "In a fight, each player uses WASD and Space on their own PC, and everyone else sees it live." | Is it smooth on every screen? |
| 5 | "If someone's PC disconnects, pause the game and let them come back." | Refresh the page in the middle of a fight. |
| 6 | "When the game ends, the loser swaps with the person who's been watching." | Is it fair? |

**Big idea: everyone asks the same referee.** That's why the screens always agree, and why cheating doesn't work.

---

## Session 4: design day

**You'll have at the end:** your own game. Pick whatever sounds most fun, in any order.

- "Draw the creatures as 16 by 16 pixel pictures, stored as letters in a file so we can change them." Then sketch yours on squared paper and ask Claude to type it in.
- "Add day and night. They swap every 6 turns. Sun Guard is stronger by day, Night Legion by night."
- "Make sound effects for moving, hitting and winning, without using any sound files."
- "Give the Wizard and Sorceress spells they can each use once." Ideas: teleport, heal, shift time, exchange two pieces, summon an elemental, revive, imprison.
- "Give every battle a random twist." Ideas: meteors, an icy floor, triple shots, runaway rocks.
- "Make the battles look better, with sparks, screen shake and a different effect for each attack."
- "Add our secret piece. It's called ___, it moves ___, and its attack is ___."
- "Change the game's name to ___."

**Big idea: is it fair?** Try a new piece in a few fights. If it always wins or always loses, change one number and try again.

When you're done, compare yours with the finished game in `ClashBoard`. Which ideas are better in yours?

---

## If something goes wrong

Finding bugs is part of the lesson. Let the Tester say what they expected and what happened, then ask Claude to fix it.

- **The page says it lost the connection:** check that the black window is still open.
- **"Already running in another window":** close the other black window.
- **Pieces or numbers haven't changed:** press *New game*. If it still looks old, look for a red message in the black window. There's probably a missing comma in `pieces.json`.
- **A total muddle:** run `CatchUp.bat`.
