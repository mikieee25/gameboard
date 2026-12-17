import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { randomBytes } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { networkInterfaces } from "node:os";
import { createState, applyAction, publicState } from "./engine.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = process.env.DATA_FILE || join(root, "data", "board.json");
const port = Number(process.env.PORT || 3000);
const hostPin =
  process.env.HOST_PIN || String(Math.floor(100000 + Math.random() * 900000));
let state;
try {
  state = JSON.parse(readFileSync(file, "utf8"));
} catch {
  state = createState();
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/live" });

function save(next) {
  state = next;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(state));
  renameSync(`${file}.tmp`, file);
  const payload = JSON.stringify({ type: "state", state: publicState(state) });
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(payload);
  });
}

function action(res, payload) {
  try {
    save(applyAction(state, payload));
    res.json({ state: publicState(state) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

function host(req, res, next) {
  if (req.header("x-host-pin") !== hostPin)
    return res.status(403).json({ error: "Host PIN required." });
  next();
}

function photo(value) {
  if (!value) return null;
  if (
    typeof value !== "string" ||
    value.length > 700000 ||
    !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  )
    throw new Error("Choose a JPG, PNG, or WebP photo under 500 KB.");
  return value;
}

const token = () => randomBytes(24).toString("hex");
const code = () => randomBytes(3).toString("hex").toUpperCase();
const lanUrls = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter((address) => address?.family === "IPv4" && !address.internal)
    .map((address) => `http://${address.address}:${port}`);

app.get("/api/state", (_req, res) => res.json(publicState(state)));
app.get("/api/network", (_req, res) => res.json({ urls: lanUrls() }));
app.post("/api/host/login", host, (_req, res) => res.json({ ok: true }));
app.post("/api/join", (req, res) => {
  try {
    const credential = token();
    const gameId = req.body.gameId || state.activeGameId;
    const next = applyAction(state, {
      type: "addPlayer",
      gameId,
      name: req.body.name,
      avatar: req.body.avatar,
      photo: photo(req.body.photo),
      token: credential,
      code: null,
    });
    const player = next.games.find((game) => game.id === gameId).players.at(-1);
    save(next);
    res.json({
      playerId: player.id,
      token: credential,
      gameId,
      state: publicState(state),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});
app.post("/api/claim", (req, res) => {
  try {
    const credential = token();
    const gameId = req.body.gameId || state.activeGameId;
    const next = applyAction(state, {
      type: "claim",
      gameId,
      code: String(req.body.code || "")
        .trim()
        .toUpperCase(),
      token: credential,
    });
    const player = next.games
      .find((game) => game.id === gameId)
      .players.find((player) => player.token === credential);
    save(next);
    res.json({
      playerId: player.id,
      token: credential,
      gameId,
      state: publicState(state),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});
app.post("/api/bet", (req, res) => {
  const game = state.games.find((game) => game.id === req.body.gameId);
  const player = game?.players.find(
    (player) => player.id === req.body.playerId
  );
  if (!player || !player.token || player.token !== req.header("x-player-token"))
    return res
      .status(403)
      .json({ error: "This phone is not linked to that player." });
  action(res, {
    type: "bet",
    gameId: game.id,
    playerId: player.id,
    amount: req.body.amount,
  });
});
app.post("/api/player/photo", (req, res) => {
  const game = state.games.find((game) => game.id === req.body.gameId);
  const player = game?.players.find((player) => player.id === req.body.playerId);
  if (!player || !player.token || player.token !== req.header("x-player-token"))
    return res.status(403).json({ error: "This phone is not linked to that player." });
  try {
    action(res, { type: "updatePhoto", gameId: game.id, playerId: player.id, photo: photo(req.body.photo) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});
app.post("/api/host/action", host, (req, res) => {
  const allowed = [
    "addGame",
    "switchGame",
    "lock",
    "reopen",
    "settle",
    "nextRound",
    "reset",
    "removePlayer",
  ];
  if (!allowed.includes(req.body.type))
    return res.status(400).json({ error: "Unknown host action." });
  action(res, req.body);
});
app.post("/api/host/player", host, (req, res) => {
  try {
    const gameId = req.body.gameId || state.activeGameId;
    let claimCode = code();
    while (
      state.games.some((game) =>
        game.players.some((player) => player.code === claimCode)
      )
    )
      claimCode = code();
    const next = applyAction(state, {
      type: "addPlayer",
      gameId,
      name: req.body.name,
      avatar: req.body.avatar,
      photo: photo(req.body.photo),
      token: null,
      code: claimCode,
    });
    save(next);
    res.json({ code: claimCode, state: publicState(state) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.use(express.static(join(root, "dist")));
app.get("/{*path}", (req, res) => {
  const index = join(root, "dist", "index.html");
  if (existsSync(index)) res.sendFile(index);
  else
    res
      .status(404)
      .send("Build the client with npm run build, or run npm run dev.");
});
app.use((error, _req, res, _next) =>
  res.status(400).json({ error: error.message })
);

server.listen(port, "0.0.0.0", () => {
  console.log(`GameBoard listening on http://0.0.0.0:${port}`);
  lanUrls().forEach((url) => console.log(`LAN link: ${url}`));
  console.log(`Host PIN: ${hostPin}`);
});
