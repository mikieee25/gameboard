import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";

test("LAN API protects host and player actions and broadcasts changes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gameboard-"));
  const port = 40000 + Math.floor(Math.random() * 20000);
  const server = spawn(process.execPath, ["server/index.mjs"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      HOST_PIN: "123456",
      DATA_FILE: join(dir, "board.json"),
    },
    stdio: "ignore",
  });
  const base = `http://127.0.0.1:${port}`;
  const post = async (path, body, headers = {}) => {
    const response = await fetch(`${base}/api/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      try {
        if ((await fetch(`${base}/api/state`)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(ready, "server started");
    const state = await (await fetch(`${base}/api/state`)).json();
    const gameId = state.activeGameId;
    assert.equal(
      (await post("host/action", { type: "lock", gameId })).status,
      403
    );
    const socket = new WebSocket(`ws://127.0.0.1:${port}/live`);
    await new Promise((resolve, reject) => {
      socket.once("open", resolve);
      socket.once("error", reject);
    });
    const broadcast = new Promise((resolve) =>
      socket.once("message", (data) => resolve(JSON.parse(data)))
    );
    const joined = await post("join", { gameId, name: "Alex" });
    assert.equal(joined.status, 200);
    assert.equal((await broadcast).state.games[0].players[0].name, "Alex");
    assert.equal(
      (await post("bet", { gameId, playerId: joined.data.playerId, amount: 3 }))
        .status,
      403
    );
    assert.equal(
      (
        await post(
          "bet",
          { gameId, playerId: joined.data.playerId, amount: 3 },
          { "x-player-token": joined.data.token }
        )
      ).status,
      200
    );
    const undone = await post(
      "bet",
      { gameId, playerId: joined.data.playerId, amount: 0 },
      { "x-player-token": joined.data.token }
    );
    assert.equal(undone.status, 200);
    assert.equal(undone.data.state.games[0].players[0].chips, 10);
    assert.equal(undone.data.state.games[0].players[0].bet, 0);
    assert.equal(
      (
        await post(
          "bet",
          { gameId, playerId: joined.data.playerId, amount: 3 },
          { "x-player-token": joined.data.token }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await post(
          "host/action",
          { type: "lock", gameId },
          { "x-host-pin": "123456" }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await post(
          "bet",
          { gameId, playerId: joined.data.playerId, amount: 0 },
          { "x-player-token": joined.data.token }
        )
      ).status,
      400
    );
    const result = await post(
      "host/action",
      { type: "settle", gameId, winnerIds: [joined.data.playerId] },
      { "x-host-pin": "123456" }
    );
    assert.equal(result.status, 200);
    assert.equal(result.data.state.games[0].players[0].chips, 10);
    assert.equal(result.data.state.games[0].players[0].points, 3);
    socket.close();
  } finally {
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
