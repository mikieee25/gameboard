import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ChevronLeft, ChevronRight, Coins, Dice5, Radio, Trophy, Users } from "lucide-react";
import type { Game } from "./types";

const pageSizeFor = (width: number, height: number) => width >= 1500 ? (height < 900 ? 4 : 5) : width >= 901 ? 4 : width >= 601 ? 4 : 2;

export default function TvView({
  game,
  connected,
  shareUrl,
}: {
  game: Game;
  connected: boolean;
  shareUrl: string;
}) {
  const pot = game.players.reduce((sum, player) => sum + player.bet, 0);
  const result = game.phase === "finished" ? game.history[0] : null;
  const players = [...game.players].sort((a, b) => b.bet - a.bet || b.points - a.points);
  const status = game.phase === "betting" ? "Bets are open" : game.phase === "locked" ? "Bets are locked" : "Round complete";
  const [pageSize, setPageSize] = useState(() => pageSizeFor(window.innerWidth, window.innerHeight));
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(players.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visiblePlayers = players.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  useEffect(() => {
    const resize = () => setPageSize(pageSizeFor(window.innerWidth, window.innerHeight));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => setPage(0), [game.id]);
  useEffect(() => {
    if (pageCount < 2 || pageSize < 8) return;
    const timer = window.setInterval(() => setPage(value => (value + 1) % pageCount), 9000);
    return () => window.clearInterval(timer);
  }, [pageCount, pageSize]);

  return (
    <main className={`tv-screen accent-${game.color}${visiblePlayers.length > 4 ? " crowded" : ""}`}>
      <header className="tv-header">
        <div className="tv-brand"><span><Dice5 aria-hidden="true" /></span><strong>GameBoard<span>.</span></strong><small>GAME NIGHT LIVE</small></div>
        <div className={`tv-connection${connected ? "" : " offline"}`}><Radio aria-hidden="true" /> {connected ? "LIVE ON LAN" : "RECONNECTING"}</div>
      </header>

      <section className="tv-hero" aria-label="Current game">
        <div className="tv-hero-game">
          <span className="tv-kicker">NOW PLAYING <i /> ROUND {String(game.round).padStart(2, "0")}</span>
          <h1><span aria-hidden="true">{game.icon}</span>{game.title}</h1>
          <p>{status}</p>
        </div>
        <div className="tv-pot">
          <span><Coins aria-hidden="true" /> {result ? "PELP CREDITS AWARDED" : "PELP CREDITS IN THE POT"}</span>
          <strong>{result?.pot ?? pot}<small>PELP Credits</small></strong>
          <p>{result ? `${result.winners.join(" & ")} won this round` : game.phase === "locked" ? "The table is ready for a winner" : "Every bet makes the round bigger"}</p>
        </div>
      </section>

      <section className="tv-lineup" aria-label="Player scoreboard">
        <div className="tv-section-head">
          <div><span className="tv-kicker">THE LINEUP</span><h2>Players at the table <span>{players.length}</span></h2></div>
          <div className="tv-heading-side">
            <div className="tv-phase"><span />{status}</div>
            {pageCount > 1 && <nav className="tv-pager" aria-label="Player pages">
              <button onClick={() => setPage((currentPage + pageCount - 1) % pageCount)} aria-label="Previous players"><ChevronLeft aria-hidden="true" /></button>
              <span>Page {currentPage + 1} of {pageCount}</span>
              <button onClick={() => setPage((currentPage + 1) % pageCount)} aria-label="Next players"><ChevronRight aria-hidden="true" /></button>
            </nav>}
          </div>
        </div>
        {players.length ? (
          <div className={`tv-player-grid${visiblePlayers.length === 1 ? " solo" : visiblePlayers.length === 2 ? " pair" : visiblePlayers.length === 3 ? " trio" : ""}${pageSize === 5 ? " many" : ""}`}>
            {visiblePlayers.map((player, index) => (
              <article className={`tv-player${player.photo ? " has-photo" : ""}`} key={player.id}>
                {player.photo && <img className="tv-player-photo" src={player.photo} alt="" />}
                <div className="tv-player-top"><span>#{String(currentPage * pageSize + index + 1).padStart(2, "0")}</span><span className={player.bet ? "tv-bet active" : "tv-bet"}>{player.bet ? "In the pot" : "Waiting"}</span></div>
                <div className="tv-player-detail">
                  {!player.photo && <span className="tv-avatar" aria-hidden="true">{player.avatar}</span>}
                  <h3>{player.name}</h3>
                  <p>{player.wins} {player.wins === 1 ? "win" : "wins"} <span>·</span> {player.points} points</p>
                </div>
                <div className="tv-player-bottom"><div><span>ROUND BET</span><strong><Coins aria-hidden="true" /> {player.bet}</strong></div><small>{player.chips} {player.chips === 1 ? "PELP Credit" : "PELP Credits"} left</small></div>
              </article>
            ))}
          </div>
        ) : <div className="tv-empty"><Users aria-hidden="true" /><h3>The table is waiting</h3><p>Scan the code to join the game.</p></div>}
      </section>

      <footer className="tv-footer">
        <div className="tv-footer-message">{result ? <><Trophy aria-hidden="true" /><span><strong>{result.winners.join(" & ")} won round {result.round}</strong><small>Result saved to game history</small></span></> : <><span className="tv-footer-star">✦</span><span><strong>{game.phase === "locked" ? "Bets are locked. Game on!" : "Place your bets from your phone"}</strong><small>Every bet and every cheer, in real time.</small></span></>}</div>
        <div className="tv-join"><span><strong>JOIN THE GAME</strong><small>Scan with your phone on the same Wi-Fi</small></span><div className="tv-qr"><QRCodeSVG value={shareUrl} size={140} bgColor="#fff" fgColor="#16151c" marginSize={1} /></div></div>
      </footer>
    </main>
  );
}
