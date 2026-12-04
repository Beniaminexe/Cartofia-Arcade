# Shared game chat

Load `/assets/throwables.js`, `/assets/social/emotes.js`, `/assets/social/chat.js` and `/assets/social/chat.css`. Mount once per game page and keep the returned object as the player moves between the lobby and match.

```js
const social = Social.mount({
  container: document.querySelector('.chat-slot'),
  layout: () => matchMedia('(max-width: 680px)').matches ? 'portrait' : 'inline',
  self: mySeat,
  players: seats,
  chatButton: () => document.querySelector('.chat-toggle'),
  send: {
    chat: text => send({ type: 'chat', text }),
    emote: emote => send({ type: 'emote', emote }),
    throw: (target_seat, item) => send({ type: 'throw', target_seat, item })
  },
  onEmote: (seat, item) => showEmote(seat, item),
  onThrow: ({ from, to, item }) => showThrow(from, to, item)
});
```

- Normalize inbound WebSocket messages for `receive(message)`. Chat takes `{ type: 'chat', seat, name, text, ts }` with optional `system` and `reaction` fields. Timestamps use milliseconds. Emotes take `{ type: 'emote', seat, emote }`. Throws take `{ type: 'throw', from, to, item }`. The chat renders names and messages as text.
- Use `setPlayers(seats)` with a seat-indexed array and `setSelf(seat)` when the roster or seat changes. Use `setHistory(lines)` for server snapshots, `clear()` when leaving the table, and `setContainer(node)` when moving the chat.
- Bind your chat control to `open({ focus })` and `close({ restoreFocus })`. Add a `.social-unread[hidden]` child for the unread badge. Use `openPicker(button, 'emotes')` or `openPicker(button, 'throw', targetSeat)` for the pickers. Send callbacks can return `false` to indicate a failed delivery. Use `report(message)` to show server feedback in an open chat.
- Call `setLayout()` on viewport changes to reevaluate the supplied layout, or pass a mode directly. Modes are `inline`, `dock`, `portrait`, `landscape` and `modal`. For a sidebar with tabs, pass `{ mode, sidebar, playersPanel, playersList, tabBar }` with the Players and Chat buttons in that order. Dock mode uses tabs below 220 px of free space.

Add emotes in `emotes.js` and register the same wire ID in the API's `social_common.py`. Pickers read the registry automatically. Each entry supplies an ID, label, emoji, animation and sound cue. Throw pickers read `Throwables.items`.
