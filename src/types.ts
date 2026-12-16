export type Player = {
  id: string;
  name: string;
  avatar: string;
  photo: string | null;
  chips: number;
  bet: number;
  points: number;
  wins: number;
};
export type History = {
  id: string;
  round: number;
  winners: string[];
  pot: number;
  at: number;
};
export type Game = {
  id: string;
  title: string;
  icon: string;
  color: string;
  startingChips: number;
  round: number;
  phase: "betting" | "locked" | "finished";
  players: Player[];
  history: History[];
};
export type BoardState = {
  activeGameId: string;
  games: Game[];
  activity: string[];
  updatedAt: number;
};
export type PlayerSession = { gameId: string; playerId: string; token: string };
