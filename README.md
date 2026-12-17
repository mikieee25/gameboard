# GameBoard

A local party game scoreboard for a TV and the phones around it. Each game has its own players, PELP Credits balances, points, rounds, and history. A WebSocket connection keeps every screen current.

## Run it

Requires Node.js 20.19+ (or 22.12+).

```bash
npm ci
npm run build
npm start
```

Open `http://localhost:3000` for the host board. The server prints a six-digit **host PIN** in the terminal. Enter it through **Unlock host controls** to add games or players, lock bets, choose winners, and reset a board.

Open `http://localhost:3000/tv` on the TV, or use **Open TV view** on the host board. This separate, read-only display shows the current game, pot, each player's bet and remaining PELP Credits, round status, and a join QR code. It updates live when the host or players make changes. Large lineups rotate through player pages automatically on TV; use the page arrows to browse manually. A game supports up to 100 players.

Keep the TV and phones on the same Wi-Fi. Use **Invite players** on the host board to show a QR code and LAN link. Phones can create a player directly. When the host adds a player first, their card shows a six-character code that the player can enter on their phone.

On phones, navigation shows only **My phone** and **History**, including in landscape. The live board is available on wider displays.

For development, run `npm run dev` and open port `5173`. The API runs on port `3000`. The invite link follows the page's port.

After changing server code while using `npm start`, restart the command and refresh the page. A randomly generated host PIN changes on restart; set `HOST_PIN` for a stable PIN.

## Rules

- New players start with 10 PELP Credits by default; a new game's starting amount can be changed.
- Placing a bet moves PELP Credits from the player's balance into the round pot. Players can change or **Undo bet** to recover their PELP Credits until the host locks betting.
- The host locks bets, selects one or more winners, then uses **Save result & award PELP Credits**. Shared pots split as evenly as possible; any remaining PELP Credits go to the first selected winners.
- Saved results stay in round history. After saving, **Play again** opens the next round; **No, stay here** leaves the completed result on the board until the host is ready.
- **Points** track PELP Credits won across rounds. **PELP Credits** are the spendable balance. Reset clears both and the round history for the current game.
- A player can join each game separately. Games keep their scoreboards independent.
- In host mode, use the trash button on a player card to remove someone from the current game. Confirm the removal; saved results remain in history. Reopen betting or finish the round first if bets are locked.
- Players can take or choose a photo on their phone. It fills their TV player card and syncs to connected screens over the LAN. A linked player can replace their photo later from **My phone**.

## Data and hosting

Board data is saved in `data/board.json` after each action. Back up that file to keep a game night. Set `DATA_FILE` to use another path, `PORT` to change the port, and `HOST_PIN` to set a stable six-digit PIN:

```bash
HOST_PIN=123456 PORT=3000 npm start
```

The app is intended for a trusted local network. It uses HTTP, so do not expose the server directly to the internet. Phone camera photo capture uses the device's native image picker; browser camera APIs may require HTTPS on phones. Uploading a saved photo works over LAN HTTP.

## Checks

```bash
npm test
npm run build
```

The tests cover credit conservation, payout splitting, separate game state, private player credentials, API authorization, and WebSocket broadcasts.
