import { randomUUID } from "node:crypto";

const starter = (title, icon, color) => ({
  id: randomUUID(),
  title,
  icon,
  color,
  startingChips: 10,
  round: 1,
  phase: "betting",
  players: [],
  history: [],
});

export function createState() {
  const games = [
    starter("Exploding Kittens", "💥", "orange"),
    starter("Werewolf Deluxe", "🐺", "violet"),
    starter("Impostor Who?", "🕵️", "blue"),
  ];
  return {
    activeGameId: games[0].id,
    games,
    activity: ["The table is ready. Invite your players!"],
    updatedAt: Date.now(),
  };
}

const integer = (value, min, max, label) => {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new Error(`${label} must be ${min}–${max}.`);
  return value;
};

const gameFor = (state, id) => {
  const game = state.games.find((game) => game.id === id);
  if (!game) throw new Error("Game not found.");
  return game;
};

export function applyAction(previous, action) {
  const state = structuredClone(previous);
  const game = action.type === "addGame" ? null : gameFor(state, action.gameId);
  let message = "";

  switch (action.type) {
    case "addGame": {
      const title = String(action.title ?? "")
        .trim()
        .slice(0, 40);
      if (!title) throw new Error("Enter a game name.");
      const next = starter(
        title,
        String(action.icon ?? "🎲").slice(0, 4),
        ["orange", "violet", "blue", "green"].includes(action.color)
          ? action.color
          : "orange"
      );
      next.startingChips = integer(
        Number(action.startingChips ?? 10),
        1,
        500,
        "Starting PELP Credits"
      );
      state.games.push(next);
      state.activeGameId = next.id;
      message = `${title} joined the game shelf`;
      break;
    }
    case "switchGame":
      state.activeGameId = game.id;
      message = `Now playing ${game.title}`;
      break;
    case "addPlayer": {
      const name = String(action.name ?? "")
        .trim()
        .slice(0, 24);
      if (!name) throw new Error("Enter a player name.");
      if (
        game.players.some(
          (player) => player.name.toLowerCase() === name.toLowerCase()
        )
      )
        throw new Error("That name is already on this board.");
      if (game.players.length >= 100) throw new Error("This board is full.");
      game.players.push({
        id: randomUUID(),
        name,
        avatar: String(action.avatar ?? "😎").slice(0, 4),
        photo: action.photo ?? null,
        token: action.token,
        code: action.code,
        chips: game.startingChips,
        bet: 0,
        points: 0,
        wins: 0,
      });
      message = `${name} joined ${game.title}`;
      break;
    }
    case "claim": {
      const player = game.players.find((player) => player.code === action.code);
      if (!player) throw new Error("Join code not found.");
      if (!player.code) throw new Error("Player already claimed.");
      player.token = action.token;
      player.code = null;
      message = `${player.name} connected their phone`;
      break;
    }
    case "updatePhoto": {
      const player = game.players.find((player) => player.id === action.playerId);
      if (!player) throw new Error("Player not found.");
      player.photo = action.photo;
      message = `${player.name} updated their photo`;
      break;
    }
    case "removePlayer": {
      if (game.phase === "locked")
        throw new Error("Bets are locked. Reopen betting or finish the round first.");
      const index = game.players.findIndex((player) => player.id === action.playerId);
      if (index < 0) throw new Error("Player not found.");
      const [player] = game.players.splice(index, 1);
      message = `${player.name} was removed from ${game.title}`;
      break;
    }
    case "bet": {
      if (game.phase !== "betting") throw new Error("Betting is closed.");
      const player = game.players.find(
        (player) => player.id === action.playerId
      );
      if (!player) throw new Error("Player not found.");
      const amount = integer(action.amount, 0, 100000, "Bet");
      if (amount > player.chips + player.bet)
        throw new Error("Not enough PELP Credits.");
      player.chips += player.bet - amount;
      player.bet = amount;
      message = `${player.name} put ${amount} PELP Credits in the pot`;
      break;
    }
    case "lock":
      if (game.phase !== "betting") throw new Error("Bets are already locked.");
      if (!game.players.some((player) => player.bet > 0))
        throw new Error("Place at least one bet first.");
      game.phase = "locked";
      message = `Bets are locked for round ${game.round}`;
      break;
    case "reopen":
      if (game.phase !== "locked") throw new Error("Betting is already open.");
      game.phase = "betting";
      message = `Betting reopened for round ${game.round}`;
      break;
    case "settle": {
      if (game.phase !== "locked")
        throw new Error("Lock bets before choosing winners.");
      const winnerIds = [...new Set(action.winnerIds ?? [])];
      if (
        !winnerIds.length ||
        winnerIds.some((id) => !game.players.some((player) => player.id === id))
      )
        throw new Error("Choose a valid winner.");
      const pot = game.players.reduce((sum, player) => sum + player.bet, 0);
      const share = Math.floor(pot / winnerIds.length);
      const remainder = pot % winnerIds.length;
      const winners = winnerIds.map((id, index) => {
        const player = game.players.find((player) => player.id === id);
        const payout = share + (index < remainder ? 1 : 0);
        player.chips += payout;
        player.points = (player.points || 0) + payout;
        player.wins++;
        return player.name;
      });
      game.history.unshift({
        id: randomUUID(),
        round: game.round,
        winners,
        pot,
        at: Date.now(),
      });
      game.players.forEach((player) => {
        player.bet = 0;
      });
      game.phase = "finished";
      message = `${winners.join(" & ")} won ${pot} PELP Credits!`;
      break;
    }
    case "nextRound":
      if (game.phase !== "finished")
        throw new Error("Finish the completed round before playing again.");
      game.round++;
      game.phase = "betting";
      message = `Round ${game.round} is open for betting`;
      break;
    case "reset":
      if (game.phase === "locked")
        throw new Error("Finish the round before resetting PELP Credits.");
      game.players.forEach((player) => {
        player.chips = game.startingChips;
        player.bet = 0;
        player.points = 0;
        player.wins = 0;
      });
      game.round = 1;
      game.phase = "betting";
      game.history = [];
      message = `${game.title} scoreboard reset`;
      break;
    default:
      throw new Error("Unknown action.");
  }

  state.activity = [message, ...state.activity].slice(0, 12);
  state.updatedAt = Date.now();
  return state;
}

export function publicState(state) {
  return {
    ...state,
    games: state.games.map((game) => ({
      ...game,
      players: game.players.map(({ token, code, ...player }) => player),
    })),
  };
}
