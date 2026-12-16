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
    /chips/i
  );
});

test("locking and payout split a pot exactly and start a new round", () => {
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
  assert.equal(state.games[0].round, 2);
  assert.equal(state.games[0].history[0].pot, 5);
  assert.equal(
    state.games[0].players.reduce((sum, p) => sum + p.chips + p.bet, 0),
    20
  );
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

test("public state never reveals player tokens or claim codes", () => {
  const state = setup();
  const player = publicState(state).games[0].players[0];
  assert.equal(player.token, undefined);
  assert.equal(player.code, undefined);
});
