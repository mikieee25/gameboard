import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Button } from "@heroui/react";
import { QRCodeSVG } from "qrcode.react";
import gsap from "gsap";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CircleHelp,
  Coins,
  Copy,
  Crown,
  Dice5,
  History,
  LockKeyhole,
  Minus,
  Moon,
  Plus,
  Radio,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  Trash2,
  Tv,
  Users,
  Wallet,
  Wifi,
  X,
} from "lucide-react";
import { getState, request } from "./api";
import TvView from "./TvView";
import type { BoardState, Player, PlayerSession } from "./types";

type ModalName =
  "game" | "player" | "removePlayer" | "winner" | "result" | "share" | "history" | "host" | null;
type Sessions = Record<string, PlayerSession>;
const avatars = ["😎", "🦊", "🐺", "👾", "🔥", "🦄", "🐸", "🐱"];
const icons = ["🎲", "💥", "🐺", "🕵️", "🃏", "👑", "🎯", "🚀"];
const colors = ["orange", "violet", "blue", "green"];
const phoneDevice = /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent);

function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "") as T;
  } catch {
    return fallback;
  }
}

function Avatar({
  player,
  size = "normal",
}: {
  player: Player;
  size?: "normal" | "large" | "small";
}) {
  return (
    <span
      className={`avatar avatar-${size}`}
      aria-label={`${player.name}'s avatar`}
    >
      {player.photo ? <img src={player.photo} alt="" /> : player.avatar}
    </span>
  );
}

function Overlay({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () => [
      ...(dialogRef.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled),input:not(:disabled),select:not(:disabled)"
      ) || []),
    ];
    (
      dialogRef.current?.querySelector<HTMLElement>("input:not(:disabled)") ||
      focusable()[0]
    )?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className={`dialog ${wide ? "dialog-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="dialog-head">
          <div>
            <span className="eyebrow">GAMEBOARD</span>
            <h2>{title}</h2>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export default function App() {
  const [board, setBoard] = useState<BoardState | null>(null);
  const [connected, setConnected] = useState(false);
  const [view, setView] = useState<"board" | "phone">(() =>
    new URLSearchParams(location.search).get("view") === "phone" ||
    phoneDevice || window.innerWidth < 700
      ? "phone"
      : "board"
  );
  useEffect(() => {
    const phoneWidth = window.matchMedia("(max-width: 699px)");
    const keepPhoneView = () => { if (phoneDevice || phoneWidth.matches) setView("phone"); };
    phoneWidth.addEventListener("change", keepPhoneView);
    return () => phoneWidth.removeEventListener("change", keepPhoneView);
  }, []);
  const [theme, setTheme] = useState<"dark" | "light">(() =>
    readLocal("gb-theme", "dark")
  );
  const [modal, setModal] = useState<ModalName>(null);
  const [hostPin, setHostPin] = useState(
    () => sessionStorage.getItem("gb-host-pin") || ""
  );
  const [sessions, setSessions] = useState<Sessions>(() =>
    readLocal("gb-sessions", {})
  );
  const [claimCodes, setClaimCodes] = useState<Record<string, string>>(() =>
    readLocal("gb-claim-codes", {})
  );
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [betAmount, setBetAmount] = useState(1);
  const [winnerIds, setWinnerIds] = useState<string[]>([]);
  const [removePlayerId, setRemovePlayerId] = useState<string | null>(null);
  const [networkUrls, setNetworkUrls] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [avatar, setAvatar] = useState("😎");
  const [joinMode, setJoinMode] = useState<"new" | "claim">("new");
  const [busy, setBusy] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);

  const game =
    board?.games.find((game) => game.id === board.activeGameId) ||
    board?.games[0];
  const session = game && sessions[game.id];
  const me = game?.players.find((player) => player.id === session?.playerId);
  const pot = game?.players.reduce((sum, player) => sum + player.bet, 0) || 0;
  const finishedResult = game?.phase === "finished" ? game.history[0] : null;
  const playerToRemove = game?.players.find((player) => player.id === removePlayerId);
  const livePlayers = game?.players.length || 0;
  const shareUrl = useMemo(() => {
    const base = networkUrls[0] || location.origin;
    const url = new URL(base);
    url.port = location.port;
    url.searchParams.set("view", "phone");
    return url.toString();
  }, [networkUrls]);

  useEffect(() => {
    getState()
      .then(setBoard)
      .catch(() => setError("Cannot reach the GameBoard server."));
    request<{ urls: string[] }>("network")
      .then((data) => setNetworkUrls(data.urls))
      .catch(() => {});
    let socket: WebSocket;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    function connect() {
      socket = new WebSocket(
        `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/live`
      );
      socket.onopen = () => setConnected(true);
      socket.onclose = () => {
        setConnected(false);
        if (active) timer = setTimeout(connect, 1800);
      };
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "state") setBoard(message.state);
      };
    }
    connect();
    return () => {
      active = false;
      clearTimeout(timer);
      socket?.close();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("gb-theme", JSON.stringify(theme));
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    localStorage.setItem("gb-sessions", JSON.stringify(sessions));
  }, [sessions]);
  useEffect(() => {
    localStorage.setItem("gb-claim-codes", JSON.stringify(claimCodes));
  }, [claimCodes]);
  useEffect(() => {
    if (me) setBetAmount(me.bet || Math.min(1, me.chips));
  }, [me?.id, me?.bet, game?.id]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);

  useLayoutEffect(() => {
    if (
      !boardRef.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const context = gsap.context(() => {
      gsap.fromTo(
        ".enter",
        { y: 16, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.5,
          stagger: 0.055,
          ease: "power2.out",
          clearProps: "all",
        }
      );
    }, boardRef);
    return () => context.revert();
  }, [game?.id, view]);

  function showError(value: unknown) {
    setError(value instanceof Error ? value.message : "Something went wrong.");
  }
  async function doHost(payload: object, success?: string) {
    if (!hostPin) {
      setModal("host");
      return false;
    }
    setBusy(true);
    setError("");
    try {
      const result = await request<{ state: BoardState }>(
        "host/action",
        payload,
        { hostPin }
      );
      setBoard(result.state);
      if (success) setToast(success);
      return true;
    } catch (error) {
      showError(error);
      if (error instanceof Error && error.message.includes("PIN"))
        setModal("host");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const pin = new FormData(event.currentTarget).get("pin") as string;
    setBusy(true);
    setError("");
    try {
      await request("host/login", {}, { hostPin: pin });
      sessionStorage.setItem("gb-host-pin", pin);
      setHostPin(pin);
      setModal(null);
      setToast("Host controls unlocked");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }
  async function addGame(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hostPin) {
      setModal("host");
      return;
    }
    const data = new FormData(event.currentTarget);
    await doHost(
      {
        type: "addGame",
        title: data.get("title"),
        icon: data.get("icon"),
        color: data.get("color"),
        startingChips: Number(data.get("chips")),
      },
      "New game added"
    );
    setModal(null);
  }
  async function addPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!game) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    if (!name) return;
    setBusy(true);
    setError("");
    try {
      if (view === "board" && hostPin) {
        const result = await request<{ code: string; state: BoardState }>(
          "host/player",
          { gameId: game.id, name, avatar, photo },
          { hostPin }
        );
        const player = result.state.games
          .find((item) => item.id === game.id)
          ?.players.at(-1);
        if (player)
          setClaimCodes((old) => ({ ...old, [player.id]: result.code }));
        setBoard(result.state);
        setToast(`${name} added · phone code ${result.code}`);
      } else {
        const result = await request<{
          gameId: string;
          playerId: string;
          token: string;
          state: BoardState;
        }>("join", { gameId: game.id, name, avatar, photo });
        setSessions((old) => ({
          ...old,
          [game.id]: {
            gameId: game.id,
            playerId: result.playerId,
            token: result.token,
          },
        }));
        setBoard(result.state);
        setView("phone");
        setToast(`Welcome, ${name}!`);
      }
      setPhoto(null);
      setModal(null);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }
  async function claim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!game) return;
    const code = String(
      new FormData(event.currentTarget).get("code") || ""
    ).trim();
    setBusy(true);
    setError("");
    try {
      const result = await request<{
        gameId: string;
        playerId: string;
        token: string;
        state: BoardState;
      }>("claim", { gameId: game.id, code });
      setSessions((old) => ({
        ...old,
        [game.id]: {
          gameId: game.id,
          playerId: result.playerId,
          token: result.token,
        },
      }));
      setBoard(result.state);
      setToast("Your phone is linked");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }
  async function placeBet(amount: number) {
    if (!game || !session) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<{ state: BoardState }>(
        "bet",
        { gameId: game.id, playerId: session.playerId, amount },
        { playerToken: session.token }
      );
      setBoard(result.state);
      setToast(
        amount ? `${amount} PELP Credits in the pot` : `${me?.bet || 0} PELP Credits returned to your balance`
      );
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }
  async function encodePhoto(file: File) {
    if (!file.type.startsWith("image/")) {
      throw new Error("Choose an image file.");
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 640 / Math.max(image.width, image.height));
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas
        .getContext("2d")!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/jpeg", 0.78);
      if (encoded.length > 700000)
        throw new Error("Photo is too large. Try a smaller image.");
      return encoded;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function savePhoto(file?: File) {
    if (!file) return;
    try {
      setPhoto(await encodePhoto(file));
    } catch (error) {
      showError(error);
    }
  }
  async function updateMyPhoto(file?: File) {
    if (!file || !game || !session) return;
    setBusy(true);
    setError("");
    try {
      const encoded = await encodePhoto(file);
      const result = await request<{ state: BoardState }>(
        "player/photo",
        { gameId: game.id, playerId: session.playerId, photo: encoded },
        { playerToken: session.token }
      );
      setBoard(result.state);
      setToast("Photo updated on the board");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  if (!board || !game)
    return (
      <div className="loading">
        <Dice5 size={38} />
        <p>Setting up your game table…</p>
        {error && <span>{error}</span>}
      </div>
    );

  if (location.pathname === "/tv")
    return <TvView game={game} connected={connected} shareUrl={shareUrl} />;

  return (
    <div className={`app-shell${phoneDevice ? " phone-device" : ""}`} ref={boardRef}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <Dice5 size={25} strokeWidth={2.5} />
          </span>
          <span>
            <strong>
              GameBoard<span className="brand-dot">.</span>
            </strong>
            <small>PLAY TOGETHER</small>
          </span>
        </div>
        <div className="side-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button
            className={view === "board" ? "active" : ""}
            onClick={() => setView("board")}
          >
            <Tv size={19} /> Live board <span className="nav-key">01</span>
          </button>
          <button
            className={view === "phone" ? "active" : ""}
            onClick={() => setView("phone")}
          >
            <Wallet size={19} /> My phone <span className="nav-key">02</span>
          </button>
          <button onClick={() => setModal("history")}>
            <History size={19} /> Round history
          </button>
        </nav>
        <div className="side-caption library-label">
          YOUR GAMES{" "}
          <button
            onClick={() => {
              if (!hostPin) setModal("host");
              else setModal("game");
            }}
            aria-label="Add game"
          >
            <Plus size={16} />
          </button>
        </div>
        <nav className="game-list" aria-label="Games">
          {board.games.map((item) => (
            <button
              key={item.id}
              className={item.id === game.id ? "selected" : ""}
              onClick={() => doHost({ type: "switchGame", gameId: item.id })}
            >
              <span>{item.icon}</span>
              <span className="game-name">{item.title}</span>
              {item.id === game.id && <span className="selected-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="host-card">
            <span className="host-icon">
              <ShieldCheck size={19} />
            </span>
            <strong>{hostPin ? "Host mode active" : "Hosting tonight?"}</strong>
            <p>
              {hostPin
                ? "You can control rounds and add games."
                : "Enter your host PIN to manage the board."}
            </p>
            <button
              onClick={() =>
                hostPin
                  ? (sessionStorage.removeItem("gb-host-pin"), setHostPin(""))
                  : setModal("host")
              }
            >
              {hostPin ? "Leave host mode" : "Unlock host controls"}{" "}
              <ArrowRight size={14} />
            </button>
          </div>
          <span className="side-foot">Made for nights worth remembering ✦</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand">
            <Dice5 size={22} /> GameBoard<span>.</span>
          </div>
          <div className="crumb">
            <span>Workspace</span>
            <span className="slash">/</span>
            <strong>{view === "board" ? "Live board" : "My phone"}</strong>
          </div>
          <div className="top-actions">
            <span className={`live-pill ${connected ? "" : "offline"}`}>
              <span /> {connected ? "LIVE ON LAN" : "RECONNECTING"}
            </span>
            <button
              className="icon-button theme-button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              className="icon-button mobile-menu"
              onClick={() => setModal("share")}
              aria-label="Invite players"
            >
              <Share2 size={19} />
            </button>
          </div>
        </header>

        <div className="content">
          {view === "board" ? (
            <>
              <div className="page-title enter">
                <div>
                  <span className="eyebrow">
                    <span className="eyebrow-line" /> THE LIVE EXPERIENCE
                  </span>
                  <h1>
                    Let the games <em>begin.</em>
                  </h1>
                  <p>
                    Your party, all on one board. Every bet, every cheer, in
                    real time.
                  </p>
                </div>
                <div className="title-actions">
                  <a className="outline-btn tv-open-link" href="/tv" target="_blank" rel="noopener noreferrer">
                    <Tv size={17} /> Open TV view
                  </a>
                  <Button
                    className="outline-btn"
                    onPress={() => setModal("share")}
                  >
                    <Share2 size={17} /> Invite players
                  </Button>
                  <Button
                    className="primary-btn"
                    onPress={() =>
                      hostPin ? setModal("player") : setModal("host")
                    }
                  >
                    <Plus size={18} /> Add player
                  </Button>
                </div>
              </div>

              <div
                className="game-tabs enter"
                role="tablist"
                aria-label="Choose a game"
              >
                {board.games.map((item) => (
                  <button
                    role="tab"
                    aria-selected={item.id === game.id}
                    key={item.id}
                    className={item.id === game.id ? "current" : ""}
                    onClick={() =>
                      doHost({ type: "switchGame", gameId: item.id })
                    }
                  >
                    <span>{item.icon}</span>
                    {item.title}
                  </button>
                ))}
                <button
                  className="new-game-tab"
                  onClick={() =>
                    hostPin ? setModal("game") : setModal("host")
                  }
                >
                  <Plus size={16} /> New game
                </button>
              </div>

              <section
                className={`hero-card accent-${game.color} enter`}
                aria-label="Current game"
              >
                <div className="hero-glow" />
                <div className="hero-game">
                  <div className="game-icon-large">{game.icon}</div>
                  <div>
                    <span className="hero-tag">
                      <span /> NOW PLAYING
                    </span>
                    <h2>{game.title}</h2>
                    <p>
                      Round {String(game.round).padStart(2, "0")}{" "}
                      <span className="hero-divider">·</span>{" "}
                      {game.phase === "betting"
                        ? "Place your bets"
                        : game.phase === "locked"
                          ? "Bets are locked"
                          : "Result saved"}
                    </p>
                  </div>
                </div>
                <div className="hero-pot">
                  <span className="pot-label">
                    <Coins size={17} /> {finishedResult ? "PELP CREDITS AWARDED" : "TOTAL POT"}
                  </span>
                  <div className="pot-number">
                    {finishedResult?.pot ?? pot}
                    <span>PELP Credits</span>
                  </div>
                  <div className="pot-caption">
                    {game.phase === "betting"
                      ? "The stakes are rising"
                      : game.phase === "locked"
                        ? "Ready for a winner"
                        : `${finishedResult?.winners.join(" & ")} won this round`}
                  </div>
                </div>
                <div className="hero-decoration">
                  <span>✦</span>
                  <span>✦</span>
                  <span>✦</span>
                </div>
              </section>

              <div className="stats-row enter">
                <div className="stat-card">
                  <span className="stat-icon players">
                    <Users size={20} />
                  </span>
                  <div>
                    <small>PLAYERS AT THE TABLE</small>
                    <strong>
                      {String(livePlayers).padStart(2, "0")}{" "}
                      <span>players</span>
                    </strong>
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-icon round">
                    <Activity size={20} />
                  </span>
                  <div>
                    <small>CURRENT ROUND</small>
                    <strong>
                      {String(game.round).padStart(2, "0")}{" "}
                      <span>of many more</span>
                    </strong>
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-icon phase">
                    <Radio size={20} />
                  </span>
                  <div>
                    <small>ROUND STATUS</small>
                    <strong className="phase-text">
                      {game.phase === "betting"
                        ? "Betting open"
                        : game.phase === "locked"
                          ? "Bets locked"
                          : "Round complete"}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="board-layout">
                <section className="players-section enter">
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">THE LINEUP</span>
                      <h2>
                        Players on the board{" "}
                        <span className="count-pill">{livePlayers}</span>
                      </h2>
                    </div>
                    <div className="legend">
                      <span>
                        <i className="legend-dot bet" /> In the pot
                      </span>
                      <span>
                        <i className="legend-dot waiting" /> Waiting
                      </span>
                    </div>
                  </div>
                  {game.players.length ? (
                    <div className="player-grid">
                      {[...game.players]
                        .sort((a, b) => b.chips - a.chips)
                        .map((player, index) => (
                          <article className={`player-card${player.photo ? " has-photo" : ""}`} key={player.id}>
                            {player.photo && <img className="player-card-photo" src={player.photo} alt="" />}
                            <div className="player-card-top">
                              <span className="rank">
                                #{String(index + 1).padStart(2, "0")}
                              </span>
                              <div className="player-card-actions">
                                <span className={`player-status ${player.bet ? "has-bet" : ""}`}>
                                  <span />
                                  {player.bet ? `${player.bet} in pot` : "Waiting"}
                                </span>
                                {hostPin && <button className="remove-player-button" aria-label={`Remove ${player.name}`} title={`Remove ${player.name}`} onClick={() => { setRemovePlayerId(player.id); setModal("removePlayer"); }}><Trash2 size={15} /></button>}
                              </div>
                            </div>
                            {!player.photo && <Avatar player={player} size="large" />}
                            <h3>{player.name}</h3>
                            <p>
                              {player.points
                                ? `${player.points} points · ${player.wins} wins`
                                : "Ready to play"}
                            </p>
                            <div className="player-card-bottom">
                              <div>
                                <small>PELP CREDITS</small>
                                <strong>
                                  <Coins size={17} /> {player.chips}
                                </strong>
                              </div>
                              <span className="bet-badge">
                                Bet: {player.bet}
                              </span>
                            </div>
                            {hostPin && claimCodes[player.id] && (
                              <div className="claim-note">
                                Phone code:{" "}
                                <strong>{claimCodes[player.id]}</strong>
                              </div>
                            )}
                          </article>
                        ))}
                      <button
                        className="add-player-card"
                        onClick={() =>
                          hostPin ? setModal("player") : setModal("host")
                        }
                      >
                        <span>
                          <Plus size={26} />
                        </span>
                        <strong>Add a player</strong>
                        <small>There's always room for one more</small>
                      </button>
                    </div>
                  ) : (
                    <div className="empty-players">
                      <div className="empty-graphic">🎲</div>
                      <h3>The table is waiting</h3>
                      <p>
                        Invite your friends from their phones, or add players
                        here to get started.
                      </p>
                      <Button
                        className="primary-btn"
                        onPress={() => setModal("share")}
                      >
                        <Share2 size={17} /> Invite players
                      </Button>
                    </div>
                  )}
                </section>

                <aside className="right-rail enter">
                  <section className="rail-card round-control">
                    <div className="rail-heading">
                      <span className="rail-icon">
                        <Crown size={20} />
                      </span>
                      <h3>Round control</h3>
                    </div>
                    <p>
                      Keep the table moving. Close bets, play your game, and
                      celebrate the winners.
                    </p>
                    <div className="round-progress">
                      <div className="progress-line">
                        <span className="done" />
                        <span
                          className={game.phase !== "betting" ? "done" : ""}
                        />
                        <span className={game.phase === "finished" ? "done" : ""} />
                      </div>
                      <div>
                        <span>Betting</span>
                        <span>Play</span>
                        <span>Winner</span>
                      </div>
                    </div>
                    {game.phase === "betting" ? (
                      <Button
                        className="primary-btn rail-action"
                        isDisabled={!pot || busy}
                        onPress={() =>
                          doHost(
                            { type: "lock", gameId: game.id },
                            "Bets are locked"
                          )
                        }
                      >
                        <LockKeyhole size={17} /> Lock bets
                      </Button>
                    ) : game.phase === "locked" ? (
                      <>
                        <Button
                          className="primary-btn rail-action"
                          onPress={() => {
                            if (!hostPin) setModal("host");
                            else {
                              setWinnerIds([]);
                              setModal("winner");
                            }
                          }}
                        >
                          <Trophy size={17} /> Declare winner
                        </Button>
                        <button
                          className="text-action"
                          onClick={() =>
                            doHost({ type: "reopen", gameId: game.id })
                          }
                        >
                          Reopen betting
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="saved-result">
                          <Trophy size={17} /> {finishedResult?.winners.join(" & ")} won {finishedResult?.pot} PELP Credits. Result saved to history.
                        </p>
                        <Button
                          className="primary-btn rail-action"
                          isDisabled={busy}
                          onPress={() => doHost({ type: "nextRound", gameId: game.id }, "Next round is open")}
                        >
                          <RotateCcw size={17} /> Play again
                        </Button>
                        <button className="text-action" onClick={() => setModal("history")}>View saved result</button>
                      </>
                    )}
                    <span className="control-note">
                      <CircleHelp size={14} /> Host PIN required to manage
                      rounds
                    </span>
                  </section>
                  <section className="rail-card invite-card">
                    <div className="rail-heading">
                      <span className="rail-icon invite">
                        <Wifi size={20} />
                      </span>
                      <h3>Play on your phone</h3>
                    </div>
                    <p>
                      Same Wi‑Fi, same game. Scan to join and place bets from
                      your own screen.
                    </p>
                    <div className="qr-box">
                      <QRCodeSVG
                        value={shareUrl}
                        size={130}
                        bgColor="#ffffff"
                        fgColor="#16151c"
                        marginSize={1}
                      />
                    </div>
                    <button
                      className="link-box"
                      onClick={() => {
                        navigator.clipboard
                          .writeText(shareUrl)
                          .then(() => setToast("Link copied"));
                      }}
                    >
                      <span>{shareUrl.replace(/^https?:\/\//, "")}</span>
                      <Copy size={15} />
                    </button>
                  </section>
                </aside>
              </div>

              <div className="bottom-row enter">
                <section className="activity-card">
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">AROUND THE TABLE</span>
                      <h2>Live activity</h2>
                    </div>
                    <span className="activity-live">
                      <span /> LIVE FEED
                    </span>
                  </div>
                  <div className="activity-list">
                    {board.activity.slice(0, 4).map((item, index) => (
                      <div key={`${index}-${item}`}>
                        <span className="activity-spark">
                          <Sparkles size={15} />
                        </span>
                        <p>{item}</p>
                        <span>{index === 0 ? "Just now" : "Earlier"}</span>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="activity-card quick-actions">
                  <span className="eyebrow">HOST TOOLKIT</span>
                  <h2>Keep it rolling.</h2>
                  <p>
                    Ready for a fresh start? Reset PELP Credits and scores for this
                    game.
                  </p>
                  <button
                    onClick={() => {
                      if (confirm(`Reset PELP Credits and history for ${game.title}?`))
                        doHost(
                          { type: "reset", gameId: game.id },
                          "Game reset"
                        );
                    }}
                  >
                    <RotateCcw size={17} /> Reset this game{" "}
                    <ArrowRight size={17} />
                  </button>
                  <button onClick={() => setModal("history")}>
                    <History size={17} /> View round history{" "}
                    <ArrowRight size={17} />
                  </button>
                </section>
              </div>
            </>
          ) : (
            <div className="phone-page enter">
              <div className="phone-page-head">
                <span className="eyebrow">
                  <span className="eyebrow-line" /> YOUR GAME COMPANION
                </span>
                <h1>
                  You're in the <em>game.</em>
                </h1>
                <p>Your PELP Credits, your bets, your moment.</p>
              </div>
              <div className="phone-layout">
                <div className="phone-panel">
                  <div className="phone-panel-head">
                    <span>
                      <span className="online-dot" /> CONNECTED TO GAMEBOARD
                    </span>
                    <span>
                      {game.icon} {game.title}
                    </span>
                  </div>
                  {me ? (
                    <>
                      <div className="phone-profile">
                        <Avatar player={me} size="large" />
                        <div>
                          <span>PLAYING AS</span>
                          <h2>{me.name}</h2>
                          <p>
                            Round {game.round} ·{" "}
                            {game.phase === "betting"
                              ? "Betting is open"
                              : game.phase === "locked"
                                ? "Bets are locked"
                                : "Round complete"}
                          </p>
                          <div className="phone-photo-actions">
                            <label><Camera size={14} /> Take photo<input type="file" accept="image/*" capture="environment" onChange={async (event) => { await updateMyPhoto(event.target.files?.[0]); event.target.value = ""; }} /></label>
                            <label>Choose photo<input type="file" accept="image/*" onChange={async (event) => { await updateMyPhoto(event.target.files?.[0]); event.target.value = ""; }} /></label>
                          </div>
                        </div>
                      </div>
                      <div className="phone-balances">
                        <div>
                          <span>
                            <Trophy size={17} /> YOUR POINTS
                          </span>
                          <strong>{me.points || 0}</strong>
                          <small>PELP Credits won so far</small>
                        </div>
                        <div>
                          <span>
                            <Wallet size={17} /> YOUR PELP CREDITS
                          </span>
                          <strong>{me.chips}</strong>
                          <small>Available to bet</small>
                        </div>
                        <div>
                          <span>
                            <Coins size={17} /> YOUR BET
                          </span>
                          <strong>{me.bet}</strong>
                          <small>In the pot now</small>
                        </div>
                      </div>
                      <div className="phone-bet">
                        <div className="phone-section-title">
                          <div>
                            <span className="eyebrow">MAKE YOUR MOVE</span>
                            <h3>{finishedResult ? "Round result" : "Place your bet"}</h3>
                          </div>
                          <span
                            className={
                              game.phase === "betting" ? "bet-open" : "bet-closed"
                            }
                          >
                            {game.phase === "betting" ? "OPEN" : game.phase === "locked" ? "LOCKED" : "SAVED"}
                          </span>
                        </div>
                        <p>{finishedResult
                          ? "The result is saved. Your PELP Credits and points have been updated live."
                          : "Choose how many PELP Credits to put into this round's pot. You can change it until the host locks bets."}</p>
                        {finishedResult ? (
                          <div className="phone-result">
                            <Trophy size={22} />
                            <strong>{finishedResult.winners.join(" & ")}</strong>
                            <span>won {finishedResult.pot} PELP Credits in round {finishedResult.round}</span>
                            <small>Waiting for the host to start another round.</small>
                          </div>
                        ) : (
                          <>
                        <div className="bet-stepper">
                          <button
                            onClick={() =>
                              setBetAmount(Math.max(0, betAmount - 1))
                            }
                            disabled={game.phase !== "betting"}
                            aria-label="Decrease bet"
                          >
                            <Minus size={20} />
                          </button>
                          <span>
                            <strong>{betAmount}</strong>
                            <small>PELP CREDITS</small>
                          </span>
                          <button
                            onClick={() =>
                              setBetAmount(
                                Math.min(me.chips + me.bet, betAmount + 1)
                              )
                            }
                            disabled={game.phase !== "betting"}
                            aria-label="Increase bet"
                          >
                            <Plus size={20} />
                          </button>
                        </div>
                        <input
                          aria-label="Bet amount"
                          className="bet-range"
                          type="range"
                          min="0"
                          max={Math.max(1, me.chips + me.bet)}
                          value={betAmount}
                          disabled={game.phase !== "betting"}
                          onChange={(event) =>
                            setBetAmount(Number(event.target.value))
                          }
                        />
                        <div className="bet-range-label">
                          <span>0 PELP Credits</span>
                          <span>All in · {me.chips + me.bet}</span>
                        </div>
                        <div className="bet-presets">
                          {[1, 2, 5, me.chips + me.bet]
                            .filter(
                              (value, index, all) =>
                                value <= me.chips + me.bet &&
                                all.indexOf(value) === index
                            )
                            .map((value) => (
                              <button
                                key={value}
                                className={betAmount === value ? "chosen" : ""}
                                onClick={() => setBetAmount(value)}
                                disabled={game.phase !== "betting"}
                              >
                                {value === me.chips + me.bet
                                  ? "All in"
                                  : `+${value}`}
                              </button>
                            ))}
                        </div>
                        <Button
                          className="primary-btn bet-submit"
                          isDisabled={
                            game.phase !== "betting" ||
                            busy ||
                            betAmount === me.bet
                          }
                          onPress={() => placeBet(betAmount)}
                        >
                          {game.phase === "betting" ? (
                            <>
                              <Coins size={18} />{" "}
                              {betAmount === me.bet
                                ? "Bet saved"
                                : betAmount === 0
                                  ? "Remove bet"
                                  : `Bet ${betAmount} PELP Credits`}{" "}
                              <ArrowRight size={18} />
                            </>
                          ) : (
                            <>
                              <LockKeyhole size={18} /> Betting locked
                            </>
                          )}
                        </Button>
                        {game.phase === "betting" && me.bet > 0 && (
                          <Button
                            className="undo-bet"
                            isDisabled={busy}
                            onPress={() => placeBet(0)}
                          >
                            <RotateCcw size={16} /> Undo bet · return {me.bet} PELP Credits
                          </Button>
                        )}
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="phone-join">
                      <div className="join-illustration">🎮</div>
                      <h2>Pull up a seat.</h2>
                      <p>
                        Join {game.title} and start with {game.startingChips}{" "}
                        PELP Credits. Your phone becomes your controller.
                      </p>
                      <div className="join-tabs">
                        <button
                          className={joinMode === "new" ? "chosen" : ""}
                          onClick={() => setJoinMode("new")}
                        >
                          I'm new here
                        </button>
                        <button
                          className={joinMode === "claim" ? "chosen" : ""}
                          onClick={() => setJoinMode("claim")}
                        >
                          I have a code
                        </button>
                      </div>
                      {joinMode === "new" ? (
                        <Button
                          className="primary-btn bet-submit"
                          onPress={() => setModal("player")}
                        >
                          <Plus size={18} /> Join this game{" "}
                          <ArrowRight size={18} />
                        </Button>
                      ) : (
                        <form onSubmit={claim} className="claim-form">
                          <label>
                            6-character player code
                            <input
                              name="code"
                              placeholder="E.G. A1B2C3"
                              maxLength={6}
                              required
                            />
                          </label>
                          <Button
                            type="submit"
                            className="primary-btn bet-submit"
                            isDisabled={busy}
                          >
                            Link my phone <ArrowRight size={18} />
                          </Button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
                <aside className="phone-aside">
                  <div className="mini-game-card">
                    <span className="eyebrow">TONIGHT'S GAME</span>
                    <span className="mini-game-icon">{game.icon}</span>
                    <h3>{game.title}</h3>
                    <p>
                      Round {game.round} <span>·</span> {livePlayers} players
                    </p>
                    <div>
                      <Coins size={18} /> <strong>{pot}</strong> PELP Credits in the
                      pot
                    </div>
                  </div>
                  <div className="help-card">
                    <Sparkles size={19} />
                    <h3>How it works</h3>
                    <p>
                      Pick your bet while the round is open. The host locks bets
                      and chooses the winner. Winnings land in your PELP Credits balance
                      instantly.
                    </p>
                  </div>
                  <button
                    className="back-board"
                    onClick={() => setView("board")}
                  >
                    <ArrowLeft size={16} /> Watch the live board
                  </button>
                </aside>
              </div>
            </div>
          )}
        </div>
      </main>

      {toast && (
        <div className="gameboard-toast">
          <Check size={17} />
          {toast}
        </div>
      )}
      {error && (
        <div className="error-toast" role="alert">
          <span>{error}</span>
          <button onClick={() => setError("")} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button
          className={view === "phone" ? "active" : ""}
          onClick={() => setView("phone")}
        >
          <Wallet size={19} />
          My phone
        </button>
        <button onClick={() => setModal("history")}>
          <History size={19} />
          History
        </button>
      </nav>

      {modal === "host" && (
        <Overlay title="Host controls" onClose={() => setModal(null)}>
          <p className="dialog-copy">
            Enter the six-digit PIN shown in the server terminal to manage games
            and rounds.
          </p>
          <form onSubmit={login} className="stack-form">
            <label>
              HOST PIN
              <input
                name="pin"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="••••••"
                autoFocus
                required
              />
            </label>
            <Button
              type="submit"
              className="primary-btn form-submit"
              isDisabled={busy}
            >
              Unlock host mode <ArrowRight size={17} />
            </Button>
          </form>
        </Overlay>
      )}
      {modal === "removePlayer" && playerToRemove && (
        <Overlay title={`Remove ${playerToRemove.name}?`} onClose={() => setModal(null)}>
          <p className="dialog-copy">
            This removes {playerToRemove.name} from {game.title} and disconnects their phone. Saved round results stay in history.
            {playerToRemove.bet > 0 && ` Their bet of ${playerToRemove.bet} PELP Credits leaves the current pot.`}
          </p>
          {game.phase === "locked" && <p className="dialog-copy">Reopen betting or finish the round before removing a player.</p>}
          <div className="result-actions">
            <Button className="outline-btn" onPress={() => setModal(null)}>Keep player</Button>
            <Button
              className="primary-btn danger-btn"
              isDisabled={busy || game.phase === "locked"}
              onPress={async () => {
                if (await doHost({ type: "removePlayer", gameId: game.id, playerId: playerToRemove.id }, `${playerToRemove.name} removed`)) {
                  setClaimCodes((old) => { const next = { ...old }; delete next[playerToRemove.id]; return next; });
                  setSessions((old) => old[game.id]?.playerId === playerToRemove.id ? Object.fromEntries(Object.entries(old).filter(([id]) => id !== game.id)) : old);
                  setModal(null);
                  setRemovePlayerId(null);
                }
              }}
            >
              <Trash2 size={16} /> Remove player
            </Button>
          </div>
        </Overlay>
      )}
      {modal === "game" && (
        <Overlay title="Add a game" onClose={() => setModal(null)}>
          <p className="dialog-copy">
            Give the next game night a board of its own.
          </p>
          <form onSubmit={addGame} className="stack-form">
            <label>
              GAME NAME
              <input
                name="title"
                placeholder="e.g. Werewolf Deluxe"
                maxLength={40}
                autoFocus
                required
              />
            </label>
            <div className="form-row">
              <label>
                GAME ICON
                <select name="icon" defaultValue="🎲">
                  {icons.map((icon) => (
                    <option key={icon} value={icon}>
                      {icon} {icon === "🎲" ? "Dice" : "Game icon"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                STARTING PELP CREDITS
                <input
                  name="chips"
                  type="number"
                  min="1"
                  max="500"
                  defaultValue="10"
                  required
                />
              </label>
            </div>
            <label>
              BOARD COLOR
              <select name="color" defaultValue="orange">
                {colors.map((color) => (
                  <option key={color} value={color}>
                    {color[0].toUpperCase() + color.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              type="submit"
              className="primary-btn form-submit"
              isDisabled={busy}
            >
              Create game <ArrowRight size={17} />
            </Button>
          </form>
        </Overlay>
      )}
      {modal === "player" && (
        <Overlay
          title={view === "board" ? "Add a player" : "Join the game"}
          onClose={() => {
            setModal(null);
            setPhoto(null);
          }}
        >
          <p className="dialog-copy">
            A great game starts with the people around the table.
          </p>
          <form onSubmit={addPlayer} className="stack-form">
            <label>
              PLAYER OR TEAM NAME
              <input
                name="name"
                placeholder="e.g. Alex or Team Wolf"
                maxLength={24}
                autoFocus
                required
              />
            </label>
            <label>
              PROFILE OR GROUP PHOTO
              <span className="photo-picker">
                <span className="photo-preview">
                  {photo ? <img src={photo} alt="Selected profile" /> : avatar}
                </span>
                <span>
                  <strong>{photo ? "Photo selected" : "Add a photo"}</strong>
                  <small>Upload a selfie, group shot, or use an avatar</small>
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => savePhoto(event.target.files?.[0])}
                />
              </span>
            </label>
            <label className="camera-pick">
              <Camera size={17} /> Take a photo
              <input
                type="file"
                accept="image/*"
                capture="user"
                onChange={(event) => savePhoto(event.target.files?.[0])}
              />
            </label>
            <div className="avatar-picker" aria-label="Choose avatar">
              {avatars.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={avatar === item && !photo ? "chosen" : ""}
                  onClick={() => {
                    setAvatar(item);
                    setPhoto(null);
                  }}
                  aria-label={`Use ${item} avatar`}
                >
                  {item}
                </button>
              ))}
            </div>
            <Button
              type="submit"
              className="primary-btn form-submit"
              isDisabled={busy}
            >
              Add to board <ArrowRight size={17} />
            </Button>
            {view === "board" && (
              <p className="form-hint">
                A phone code will appear on the new player's card.
              </p>
            )}
          </form>
        </Overlay>
      )}
      {modal === "winner" && (
        <Overlay title="Crown the winner" onClose={() => setModal(null)}>
          <p className="dialog-copy">
            Select one or more winners. The <strong>{pot} PELP Credits in the pot</strong> will
            be split between them.
          </p>
          <div className="winner-list">
            {game.players.map((player) => (
              <button
                key={player.id}
                className={winnerIds.includes(player.id) ? "chosen" : ""}
                onClick={() =>
                  setWinnerIds((old) =>
                    old.includes(player.id)
                      ? old.filter((id) => id !== player.id)
                      : [...old, player.id]
                  )
                }
              >
                <Avatar player={player} size="small" />
                <span>
                  {player.name}
                  <small>
                    {player.bet} bet · {player.chips} PELP Credits
                  </small>
                </span>
                {winnerIds.includes(player.id) && <Check size={18} />}
              </button>
            ))}
          </div>
          <Button
            className="primary-btn form-submit"
            isDisabled={!winnerIds.length || busy}
            onPress={async () => {
              const saved = await doHost(
                { type: "settle", gameId: game.id, winnerIds },
                "Result saved to history"
              );
              if (saved) setModal("result");
            }}
          >
            Save result & award {pot} PELP Credits <Trophy size={17} />
          </Button>
        </Overlay>
      )}
      {modal === "result" && finishedResult && (
        <Overlay title="Result saved!" onClose={() => setModal(null)}>
          <div className="result-prompt">
            <span className="result-icon"><Trophy size={32} /></span>
            <span className="eyebrow">ROUND {finishedResult.round} COMPLETE</span>
            <h3>{finishedResult.winners.join(" & ")} won!</h3>
            <p>{finishedResult.pot} PELP Credits awarded. This result is saved in round history.</p>
          </div>
          <h3 className="play-again-question">Play again?</h3>
          <div className="result-actions">
            <Button className="outline-btn" onPress={() => setModal(null)}>No, stay here</Button>
            <Button
              className="primary-btn"
              isDisabled={busy}
              onPress={async () => {
                if (await doHost({ type: "nextRound", gameId: game.id }, "Next round is open")) setModal(null);
              }}
            >
              Yes, next round <ArrowRight size={17} />
            </Button>
          </div>
        </Overlay>
      )}
      {modal === "share" && (
        <Overlay title="Bring everyone in" onClose={() => setModal(null)}>
          <p className="dialog-copy">
            Connect phones to the same Wi‑Fi as the TV, then scan this code or
            open the address below.
          </p>
          <div className="share-qr">
            <QRCodeSVG
              value={shareUrl}
              size={180}
              bgColor="#ffffff"
              fgColor="#17161d"
              marginSize={1}
            />
          </div>
          <button
            className="share-link"
            onClick={() =>
              navigator.clipboard
                .writeText(shareUrl)
                .then(() => setToast("Link copied"))
            }
          >
            {shareUrl}
            <Copy size={17} />
          </button>
          <p className="form-hint">
            If the link does not open, use another LAN address shown on the
            server or check the firewall.
          </p>
        </Overlay>
      )}
      {modal === "history" && (
        <Overlay title="Round history" onClose={() => setModal(null)} wide>
          <p className="dialog-copy">The highlights from {game.title}.</p>
          <div className="history-list">
            {game.history.length ? (
              game.history.map((item) => (
                <div key={item.id}>
                  <span className="history-crown">
                    <Trophy size={19} />
                  </span>
                  <div>
                    <strong>{item.winners.join(" & ")}</strong>
                    <small>
                      Won round {item.round} ·{" "}
                      {new Date(item.at).toLocaleString()}
                    </small>
                  </div>
                  <span>{item.pot} PELP Credits</span>
                </div>
              ))
            ) : (
              <div className="history-empty">
                No rounds settled yet. The best moments are still ahead.
              </div>
            )}
          </div>
        </Overlay>
      )}
    </div>
  );
}
