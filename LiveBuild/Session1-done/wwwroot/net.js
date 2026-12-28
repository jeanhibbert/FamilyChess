// A tiny SignalR client: just enough of Microsoft's JSON protocol to send requests and receive messages,
// so the game needs no downloads and works with the internet switched off.
// Every message is JSON followed by the invisible character 0x1E.
const END = '\u001e';

export function connect({ handlers, onOpen, onLost }) {
  let socket, ready = false, lastHeard = 0;

  function open() {
    const ws = socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/hub`);
    ws.onopen = () => { lastHeard = Date.now(); ws.send(JSON.stringify({ protocol: 'json', version: 1 }) + END); };
    ws.onmessage = e => {
      lastHeard = Date.now();
      for (const text of e.data.split(END)) {
        if (!text) continue;
        const msg = JSON.parse(text);
        if (msg.type === undefined) { ready = true; onOpen(); }              // reply to our greeting
        else if (msg.type === 1) handlers[msg.target]?.(...msg.arguments);   // the server calls us
      }
    };
    ws.onclose = () => { ready = false; onLost(); setTimeout(open, 1000); };
  }

  // "Still here" messages, and give up on a connection that has gone silent.
  setInterval(() => {
    if (!ready) return;
    if (Date.now() - lastHeard > 40000) socket.close();
    else socket.send('{"type":6}' + END);
  }, 10000);
  open();

  return (target, ...args) => { if (ready) socket.send(JSON.stringify({ type: 1, target, arguments: args }) + END); };
}
