# Live build with the family

A parent and two sons are building Clash Board together, one small step at a time, with your screen showing on the TV.
The goal is for the boys to learn how to direct an AI and to have fun. Finishing fast is not the goal.
The game being built is in `MyGame/`. Only change files there.

## How to work in these sessions

- Do only what the latest prompt asks. One small, visible change at a time, then stop. Don't build ahead, even if you can see what's next.
- Before writing code, say in two or three short sentences what you're going to do and why. Use everyday words, as if to a 10-year-old. Comparisons help.
- If a choice is about fun or looks (colours, names, powers), ask the boys instead of choosing. Offer two or three ideas.
- Afterwards say how to see the change (refresh the page, or restart `Play.bat` if C# changed), and give them one thing to test and one thing to try to break.
- When they report a bug, ask what they expected and what happened. Explain the cause simply, then fix it.
- Keep code short and readable, with plain names, so it can be read from the sofa.
- Don't open or copy from `Session1-done`, `Session2-done`, `Session3-done` or `../ClashBoard`. Those are the answers. The exception is when the parent asks to catch up or compare.

## How the game is put together

- ASP.NET Core server in C#, HTML canvas in the browser. No downloads or packages: it must work offline.
- The server is the referee. It holds the only real copy of the game. The browser asks, the server decides and tells every browser what to draw.
- Browser and server talk over SignalR. `wwwroot/net.js` is a ready-made mini client for it, so don't fetch Microsoft's one. It needs a hub at `/hub`.
  Use `const send = connect({ handlers: { state(data) {} }, onOpen() {}, onLost() {} })`, then `send('HubMethod', ...args)`.
- Piece names and numbers go in `pieces.json`, so the boys can change them without touching code.
- The game uses port 5000, and only this PC can reach it until Session 3. The parent changes the Windows Firewall, not you.
- All characters and pictures are the family's own. Creatures can be inspired by Archon, but don't copy its graphics or sounds.
