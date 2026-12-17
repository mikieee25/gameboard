import test from "node:test";
import assert from "node:assert/strict";
import { createState, applyAction, publicState } from "./engine.mjs";

const setup = () => {
  let state = createState();
  state = applyAction(state, {
    type: "addPlayer",
    gameId: state.activeGameId,
    name: "Alex",
    token: "alex",
    code: "ALEX01",
  });
  state = applyAction(state, {
    type: "addPlayer",
    gameId: state.activeGameId,
    name: "Maya",
    token: "maya",
    code: "MAYA01",
  });
  return state;
};

test("placing and changing a bet moves chips into the pot without creating chips", () => {
  let state = setup();
  const [alex] = state.games[0].players;
  state = applyAction(state, {
    type: "bet",
    gameId: state.activeGameId,
    playerId: alex.id,
    amount: 4,
  });
  assert.equal(state.games[0].players[0].chips, 6);
  assert.equal(state.games[0].players[0].bet, 4);
  state = applyAction(state, {
    type: "bet",
    gameId: state.activeGameId,
    playerId: alex.id,
    amount: 2,
  });
  assert.equal(state.games[0].players[0].chips, 8);
  assert.equal(state.games[0].players[0].bet, 2);
  assert.throws(
    () =>
      applyAction(state, {
        type: "bet",
        gameId: state.activeGameId,
        playerId: alex.id,
        amount: 11,
      }),
    /PELP Credits/i
  );
});

test("saving a result splits the pot and keeps the completed round visible", () => {
  let state = setup();
  const [alex, maya] = state.games[0].players;
  state = applyAction(state, {
    type: "bet",
    gameId: state.activeGameId,
    playerId: alex.id,
    amount: 3,
  });
  state = applyAction(state, {
    type: "bet",
    gameId: state.activeGameId,
    playerId: maya.id,
    amount: 2,
  });
  state = applyAction(state, { type: "lock", gameId: state.activeGameId });
  assert.throws(
    () =>
      applyAction(state, {
        type: "bet",
        gameId: state.activeGameId,
        playerId: alex.id,
        amount: 1,
      }),
    /closed/i
  );
  state = applyAction(state, {
    type: "settle",
    gameId: state.activeGameId,
    winnerIds: [alex.id, maya.id],
  });
  assert.deepEqual(
    state.games[0].players.map((p) => p.chips),
    [10, 10]
  );
  assert.deepEqual(
    state.games[0].players.map((p) => p.points),
    [3, 2]
  );
  assert.equal(state.games[0].round, 1);
  assert.equal(state.games[0].phase, "finished");
  assert.equal(state.games[0].history[0].pot, 5);
  assert.deepEqual(state.games[0].history[0].winners, ["Alex", "Maya"]);
  assert.equal(
    state.games[0].players.reduce((sum, p) => sum + p.chips + p.bet, 0),
    20
  );
});

test("play again advances the round without erasing saved results", () => {
  let state = setup();
  const [alex] = state.games[0].players;
  state = applyAction(state, { type: "bet", gameId: state.activeGameId, playerId: alex.id, amount: 4 });
  state = applyAction(state, { type: "lock", gameId: state.activeGameId });
  state = applyAction(state, { type: "settle", gameId: state.activeGameId, winnerIds: [alex.id] });
  assert.throws(() => applyAction(state, { type: "settle", gameId: state.activeGameId, winnerIds: [alex.id] }), /lock/i);
  state = applyAction(state, { type: "nextRound", gameId: state.activeGameId });
  assert.equal(state.games[0].round, 2);
  assert.equal(state.games[0].phase, "betting");
  assert.equal(state.games[0].history.length, 1);
  assert.equal(state.games[0].history[0].pot, 4);
  assert.equal(state.games[0].players[0].chips, 10);
  assert.throws(() => applyAction(state, { type: "nextRound", gameId: state.activeGameId }), /completed/i);
});

test("games retain separate players and rounds", () => {
  let state = setup();
  state = applyAction(state, {
    type: "addGame",
    title: "Werewolf",
    icon: "🐺",
    color: "violet",
  });
  assert.equal(state.games[0].players.length, 2);
  assert.equal(state.games[1].players.length, 0);
  assert.equal(state.games[1].round, 1);
});

test("a game can host 50 players", () => {
  let state = createState();
  for (let index = 1; index <= 50; index++) {
    state = applyAction(state, {
      type: "addPlayer",
      gameId: state.activeGameId,
      name: `Player ${index}`,
    });
  }
  assert.equal(state.games[0].players.length, 50);
});

test("public state never reveals player tokens or claim codes", () => {
  const state = setup();
  const player = publicState(state).games[0].players[0];
  assert.equal(player.token, undefined);
  assert.equal(player.code, undefined);
});

test("a player can replace their photo without changing their score", () => {
  const state = setup();
  const player = state.games[0].players[0];
  const next = applyAction(state, {
    type: "updatePhoto",
    gameId: state.activeGameId,
    playerId: player.id,
    photo: "data:image/jpeg;base64,YQ==",
  });
  assert.equal(next.games[0].players[0].photo, "data:image/jpeg;base64,YQ==");
  assert.equal(next.games[0].players[0].chips, player.chips);
  assert.equal(state.games[0].players[0].photo, null);
  assert.throws(() => applyAction(state, {
    type: "updatePhoto", gameId: state.activeGameId, playerId: "missing", photo: "x",
  }), /Player not found/);
});

test("removing a player keeps past results and rejects removal while bets are locked", () => {
  let state = setup();
  const [alex, maya] = state.games[0].players;
  state = applyAction(state, { type: "bet", gameId: state.activeGameId, playerId: alex.id, amount: 3 });
  state = applyAction(state, { type: "lock", gameId: state.activeGameId });
  assert.throws(() => applyAction(state, { type: "removePlayer", gameId: state.activeGameId, playerId: alex.id }), /locked/i);
  state = applyAction(state, { type: "settle", gameId: state.activeGameId, winnerIds: [alex.id] });
  state = applyAction(state, { type: "removePlayer", gameId: state.activeGameId, playerId: alex.id });
  assert.deepEqual(state.games[0].players.map((player) => player.id), [maya.id]);
  assert.deepEqual(state.games[0].history[0].winners, ["Alex"]);
  assert.equal(state.games[0].phase, "finished");
  assert.throws(() => applyAction(state, { type: "removePlayer", gameId: state.activeGameId, playerId: alex.id }), /Player not found/i);
});
