import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { soundEngine } from './audio/soundEngine';
import { ChessCanvas } from './components/ChessCanvas';
import { GameHUD } from './components/GameHUD';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { TitleScreen } from './components/TitleScreen';
import { chooseBestMove, computeMaterialAdvantage } from './engine/chessAI';
import { auth, googleProvider } from './firebase/client';
import {
  abandonWaitingRoom,
  createRoom,
  findOrCreateQuickMatch,
  joinRoomByCode,
  resignOnlineMatch,
  submitOnlineMove,
  subscribeToRoom,
} from './firebase/onlineChess';
import type { ChessSceneController } from './three/ChessSceneController';
import {
  PIECE_LABELS_ID,
  type AIDifficulty,
  type BoardPiece,
  type CameraPreset,
  type ChessRoomData,
  type GameMode,
  type GamePhase,
  type GameStatusInfo,
  type LegalTarget,
  type MoveAnimationEvent,
  type PieceColor,
  type PromotionPiece,
} from './types/chess';

function extractBoardPieces(chess: Chess): BoardPiece[] {
  const board = chess.board();
  const pieces: BoardPiece[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      pieces.push({
        id: `${cell.color}_${cell.type}_${cell.square}`,
        type: cell.type,
        color: cell.color,
        square: cell.square,
      });
    }
  }
  return pieces;
}

function findKingSquare(chess: Chess, color: PieceColor): string | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

function buildStatus(chess: Chess, lastMoveLabel: string | null): GameStatusInfo {
  const mat = computeMaterialAdvantage(chess.fen());
  const isCheck = chess.isCheck();
  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isDraw = chess.isDraw();

  let winner: PieceColor | 'draw' | null = null;
  if (isCheckmate) {
    winner = chess.turn() === 'w' ? 'b' : 'w';
  } else if (isDraw || isStalemate) {
    winner = 'draw';
  }

  return {
    turn: chess.turn(),
    moveNumber: chess.moveNumber(),
    isCheck,
    isCheckmate,
    isDraw,
    isStalemate,
    winner,
    lastMoveLabel,
    whiteAdvantage: mat.whiteAdvantage,
    capturedByWhite: mat.capturedByWhite,
    capturedByBlack: mat.capturedByBlack,
  };
}

function moveToAnimationEvent(move: Move, chessAfter: Chess): MoveAnimationEvent {
  const isEnPassant = move.flags.includes('e');
  const capturedSquare = move.captured
    ? isEnPassant
      ? move.to[0] + move.from[1]
      : move.to
    : undefined;

  let rookFrom: string | undefined;
  let rookTo: string | undefined;
  if (move.flags.includes('k')) {
    rookFrom = move.color === 'w' ? 'h1' : 'h8';
    rookTo = move.color === 'w' ? 'f1' : 'f8';
  } else if (move.flags.includes('q')) {
    rookFrom = move.color === 'w' ? 'a1' : 'a8';
    rookTo = move.color === 'w' ? 'd1' : 'd8';
  }

  return {
    from: move.from,
    to: move.to,
    pieceType: move.piece,
    pieceColor: move.color,
    capturedSquare,
    capturedType: move.captured,
    capturedColor: move.captured ? (move.color === 'w' ? 'b' : 'w') : undefined,
    rookFrom,
    rookTo,
    promotedTo: move.promotion,
    isCheck: chessAfter.isCheck(),
    isCheckmate: chessAfter.isCheckmate(),
  };
}

export default function App() {
  const chessRef = useRef<Chess>(new Chess());
  const controllerRef = useRef<ChessSceneController | null>(null);
  const aiTimerRef = useRef<number | null>(null);
  const localMoveCountRef = useRef<number>(0);
  const prevRoomStatusRef = useRef<ChessRoomData['status'] | null>(null);
  const victoryTriggeredRef = useRef<boolean>(false);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [mode, setMode] = useState<GameMode>('ai');
  const [difficulty, setDifficulty] = useState<AIDifficulty>('medium');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('classic');
  const [muted, setMuted] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [canUndo, setCanUndo] = useState(false);

  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<LegalTarget[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [hintMove, setHintMove] = useState<{ from: string; to: string } | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string } | null>(null);

  // Firebase Auth & Online Multiplayer State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [onlineLobbyOpen, setOnlineLobbyOpen] = useState(false);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineRoomId, setOnlineRoomId] = useState<string | null>(null);
  const [myOnlineColor, setMyOnlineColor] = useState<PieceColor | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<ChessRoomData | null>(null);

  const [status, setStatus] = useState<GameStatusInfo>(() =>
    buildStatus(chessRef.current, null),
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshSceneHighlights = useCallback(
    (
      sel: string | null,
      targets: LegalTarget[],
      last: { from: string; to: string } | null,
      hint: { from: string; to: string } | null,
    ) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;
      const chess = chessRef.current;
      const checkSq = chess.isCheck()
        ? findKingSquare(chess, chess.turn())
        : null;
      ctrl.setSelectionAndMoves(sel, targets, last, checkSq, hint);
    },
    [],
  );

  // Live Firestore Room Sync when playing Online
  useEffect(() => {
    if (!authReady || !user || !onlineRoomId || mode !== 'online') return;

    const unsub = subscribeToRoom(onlineRoomId, (room) => {
      if (!room) return;

      if (prevRoomStatusRef.current === 'waiting' && room.status === 'playing') {
        soundEngine.playPromotion();
      }
      prevRoomStatusRef.current = room.status;
      setOnlineRoom(room);

      if (room.moveCount > localMoveCountRef.current) {
        const chess = chessRef.current;
        let appliedMove: Move | null = null;

        // Try smooth single-move replay when sequential
        if (
          room.moveCount === localMoveCountRef.current + 1 &&
          room.lastMoveFrom &&
          room.lastMoveTo
        ) {
          try {
            appliedMove = chess.move({
              from: room.lastMoveFrom as Square,
              to: room.lastMoveTo as Square,
              promotion: room.lastMovePromotion ?? undefined,
            });
          } catch {
            appliedMove = null;
          }
        }

        if (appliedMove) {
          const animEvent = moveToAnimationEvent(appliedMove, chess);
          controllerRef.current?.playMoveAnimation(animEvent);
          const nextLast = { from: appliedMove.from, to: appliedMove.to };
          const moveLabel = `${PIECE_LABELS_ID[appliedMove.piece]} ${appliedMove.from.toUpperCase()}→${appliedMove.to.toUpperCase()}`;
          const nextStatus = buildStatus(chess, moveLabel);

          setLastMove(nextLast);
          setSelectedSq(null);
          setLegalTargets([]);
          setHintMove(null);
          setStatus(nextStatus);
          refreshSceneHighlights(null, [], nextLast, null);

          if (nextStatus.isCheck && !nextStatus.isCheckmate) {
            window.setTimeout(() => soundEngine.playCheck(), 260);
          }
        } else {
          // Reconnect / catch-up sync directly from FEN
          chess.load(room.fen);
          controllerRef.current?.syncBoard(extractBoardPieces(chess));
          const nextLast =
            room.lastMoveFrom && room.lastMoveTo
              ? { from: room.lastMoveFrom, to: room.lastMoveTo }
              : null;
          const nextStatus = buildStatus(chess, null);
          setLastMove(nextLast);
          setSelectedSq(null);
          setLegalTargets([]);
          setStatus(nextStatus);
          refreshSceneHighlights(null, [], nextLast, null);
        }

        localMoveCountRef.current = room.moveCount;
      }

      if (room.status === 'finished' && !victoryTriggeredRef.current) {
        victoryTriggeredRef.current = true;
        if (room.winner === 'w' || room.winner === 'b') {
          soundEngine.playVictory();
          controllerRef.current?.triggerVictoryCelebration(room.winner);
        }
        window.setTimeout(() => {
          setPhase((prev) => (prev === 'playing' || prev === 'paused' ? 'gameover' : prev));
        }, 650);
      }
    });

    return unsub;
  }, [authReady, user, onlineRoomId, mode, refreshSceneHighlights]);

  const executeChessMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      const chess = chessRef.current;
      const move: Move = chess.move({
        from: from as Square,
        to: to as Square,
        promotion: promotion ?? 'q',
      });

      const animEvent = moveToAnimationEvent(move, chess);
      controllerRef.current?.playMoveAnimation(animEvent);

      const moveLabel = `${PIECE_LABELS_ID[move.piece]} ${move.from.toUpperCase()}→${move.to.toUpperCase()}`;
      const nextStatus = buildStatus(chess, moveLabel);
      const nextLast = { from: move.from, to: move.to };

      setSelectedSq(null);
      setLegalTargets([]);
      setHintMove(null);
      setLastMove(nextLast);
      setCanUndo(chess.history().length > 0);
      setStatus(nextStatus);

      refreshSceneHighlights(null, [], nextLast, null);

      if (mode === 'online' && onlineRoomId) {
        localMoveCountRef.current += 1;
        const endReason = nextStatus.isCheckmate
          ? 'checkmate'
          : nextStatus.isStalemate
            ? 'stalemate'
            : nextStatus.isDraw
              ? 'draw'
              : null;
        void submitOnlineMove(onlineRoomId, {
          fen: chess.fen(),
          turn: chess.turn(),
          moveCount: localMoveCountRef.current,
          lastMoveFrom: move.from,
          lastMoveTo: move.to,
          lastMovePiece: move.piece,
          lastMoveCaptured: animEvent.capturedSquare ?? null,
          lastMovePromotion: (move.promotion as PromotionPiece | undefined) ?? null,
          status: endReason ? 'finished' : 'playing',
          winner: nextStatus.winner,
          endReason,
        });
      }

      if (nextStatus.isCheckmate && nextStatus.winner && nextStatus.winner !== 'draw') {
        victoryTriggeredRef.current = true;
        soundEngine.playVictory();
        controllerRef.current?.triggerVictoryCelebration(nextStatus.winner);
        window.setTimeout(() => setPhase('gameover'), 650);
      } else if (nextStatus.isDraw || nextStatus.isStalemate) {
        victoryTriggeredRef.current = true;
        window.setTimeout(() => setPhase('gameover'), 450);
      } else if (nextStatus.isCheck) {
        window.setTimeout(() => soundEngine.playCheck(), 260);
      }
    },
    [mode, onlineRoomId, refreshSceneHighlights],
  );

  // Trigger AI move when it's Black's turn in AI mode
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'ai') return;
    const chess = chessRef.current;
    if (chess.turn() !== 'b' || chess.isGameOver()) return;

    setAiThinking(true);
    const fenSnapshot = chess.fen();

    aiTimerRef.current = window.setTimeout(() => {
      const best = chooseBestMove(fenSnapshot, difficulty);
      setAiThinking(false);
      if (best && !chessRef.current.isGameOver()) {
        executeChessMove(best.from, best.to, best.promotion as PromotionPiece | undefined);
      }
    }, 520);

    return () => {
      if (aiTimerRef.current !== null) {
        clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      setAiThinking(false);
    };
  }, [phase, mode, difficulty, status.moveNumber, status.turn, executeChessMove]);

  const handleControllerReady = useCallback((ctrl: ChessSceneController) => {
    controllerRef.current = ctrl;
    ctrl.syncBoard(extractBoardPieces(chessRef.current));
    ctrl.setTitleMode(true);
  }, []);

  const handleSquareClick = useCallback(
    (sq: string) => {
      if (phase !== 'playing' || aiThinking || pendingPromo) return;
      const chess = chessRef.current;
      if (mode === 'ai' && chess.turn() === 'b') return;
      if (mode === 'online') {
        if (!onlineRoom || onlineRoom.status !== 'playing') return;
        if (chess.turn() !== myOnlineColor) return;
      }

      // Check if clicking a valid destination square for the currently selected piece
      if (selectedSq) {
        const target = legalTargets.find((t) => t.to === sq);
        if (target) {
          if (target.isPromotion) {
            soundEngine.playClick();
            setPendingPromo({ from: selectedSq, to: sq });
            return;
          }
          executeChessMove(selectedSq, sq);
          return;
        }
      }

      // Clicking the same selected square toggles deselection
      if (selectedSq === sq) {
        setSelectedSq(null);
        setLegalTargets([]);
        refreshSceneHighlights(null, [], lastMove, hintMove);
        return;
      }

      // Otherwise check if square has a piece belonging to current turn
      const piece = chess.get(sq as Square);
      if (piece && piece.color === chess.turn()) {
        const moves = chess.moves({ square: sq as Square, verbose: true });
        const targets: LegalTarget[] = [];
        const seen = new Set<string>();

        for (const m of moves) {
          if (seen.has(m.to)) continue;
          seen.add(m.to);
          targets.push({
            to: m.to,
            isCapture: Boolean(m.captured),
            isCastle: m.flags.includes('k') || m.flags.includes('q'),
            isEnPassant: m.flags.includes('e'),
            isPromotion: Boolean(m.promotion),
          });
        }

        soundEngine.playSelect(piece.type);
        setSelectedSq(sq);
        setLegalTargets(targets);
        refreshSceneHighlights(sq, targets, lastMove, hintMove);
      } else {
        setSelectedSq(null);
        setLegalTargets([]);
        refreshSceneHighlights(null, [], lastMove, hintMove);
      }
    },
    [
      phase,
      aiThinking,
      pendingPromo,
      mode,
      onlineRoom,
      myOnlineColor,
      selectedSq,
      legalTargets,
      lastMove,
      hintMove,
      executeChessMove,
      refreshSceneHighlights,
    ],
  );

  const startNewGame = useCallback((selectedMode: 'ai' | 'local') => {
    soundEngine.unlock();
    soundEngine.playClick();
    if (aiTimerRef.current !== null) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }

    const fresh = new Chess();
    chessRef.current = fresh;
    localMoveCountRef.current = 0;
    prevRoomStatusRef.current = null;
    victoryTriggeredRef.current = false;
    setMode(selectedMode);
    setOnlineRoomId(null);
    setMyOnlineColor(null);
    setOnlineRoom(null);
    setSelectedSq(null);
    setLegalTargets([]);
    setLastMove(null);
    setHintMove(null);
    setPendingPromo(null);
    setAiThinking(false);
    setCanUndo(false);
    setCameraPreset('classic');
    setStatus(buildStatus(fresh, null));
    setPhase('playing');

    const ctrl = controllerRef.current;
    if (ctrl) {
      ctrl.syncBoard(extractBoardPieces(fresh));
      ctrl.setTitleMode(false);
      ctrl.setCameraPreset('classic');
      ctrl.clearHighlights();
    }
  }, []);

  const enterOnlineRoom = useCallback((roomId: string, myColor: PieceColor) => {
    soundEngine.unlock();
    soundEngine.playClick();
    if (aiTimerRef.current !== null) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }

    const fresh = new Chess();
    chessRef.current = fresh;
    localMoveCountRef.current = 0;
    prevRoomStatusRef.current = myColor === 'w' ? 'waiting' : 'playing';
    victoryTriggeredRef.current = false;
    setMode('online');
    setOnlineRoomId(roomId);
    setMyOnlineColor(myColor);
    setOnlineRoom(null);
    setOnlineLobbyOpen(false);
    setOnlineError(null);
    setSelectedSq(null);
    setLegalTargets([]);
    setLastMove(null);
    setHintMove(null);
    setPendingPromo(null);
    setAiThinking(false);
    setCanUndo(false);

    const startPreset: CameraPreset = myColor === 'b' ? 'black' : 'classic';
    setCameraPreset(startPreset);
    setStatus(buildStatus(fresh, null));
    setPhase('playing');

    const ctrl = controllerRef.current;
    if (ctrl) {
      ctrl.syncBoard(extractBoardPieces(fresh));
      ctrl.setTitleMode(false);
      ctrl.setCameraPreset(startPreset);
      ctrl.clearHighlights();
    }
  }, []);

  const handleRestart = useCallback(() => {
    if (mode === 'online') return;
    startNewGame(mode);
  }, [mode, startNewGame]);

  const handleBackToTitle = useCallback(() => {
    soundEngine.playClick();
    if (aiTimerRef.current !== null) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    const fresh = new Chess();
    chessRef.current = fresh;
    localMoveCountRef.current = 0;
    prevRoomStatusRef.current = null;
    victoryTriggeredRef.current = false;
    setOnlineRoomId(null);
    setMyOnlineColor(null);
    setOnlineRoom(null);
    setSelectedSq(null);
    setLegalTargets([]);
    setLastMove(null);
    setHintMove(null);
    setPendingPromo(null);
    setAiThinking(false);
    setCanUndo(false);
    setStatus(buildStatus(fresh, null));
    setPhase('title');
    controllerRef.current?.syncBoard(extractBoardPieces(fresh));
    controllerRef.current?.setTitleMode(true);
  }, []);

  const handleUndo = useCallback(() => {
    if (aiThinking || phase !== 'playing' || mode === 'online') return;
    const chess = chessRef.current;
    if (chess.history().length === 0) return;

    soundEngine.playClick();
    if (mode === 'ai' && chess.turn() === 'w' && chess.history().length >= 2) {
      chess.undo();
      chess.undo();
    } else {
      chess.undo();
    }

    setSelectedSq(null);
    setLegalTargets([]);
    setHintMove(null);
    setLastMove(null);
    setCanUndo(chess.history().length > 0);
    setStatus(buildStatus(chess, 'Langkah diurungkan'));

    const ctrl = controllerRef.current;
    if (ctrl) {
      ctrl.syncBoard(extractBoardPieces(chess));
      const checkSq = chess.isCheck() ? findKingSquare(chess, chess.turn()) : null;
      ctrl.setSelectionAndMoves(null, [], null, checkSq, null);
    }
  }, [aiThinking, mode, phase]);

  const handleHint = useCallback(() => {
    if (aiThinking || phase !== 'playing' || mode === 'online') return;
    const chess = chessRef.current;
    const best = chooseBestMove(chess.fen(), 'medium');
    if (!best) return;
    soundEngine.playSelect(best.piece);
    const nextHint = { from: best.from, to: best.to };
    setHintMove(nextHint);
    refreshSceneHighlights(selectedSq, legalTargets, lastMove, nextHint);
  }, [aiThinking, phase, mode, selectedSq, legalTargets, lastMove, refreshSceneHighlights]);

  const handleSelectCamera = useCallback((preset: CameraPreset) => {
    soundEngine.playClick();
    setCameraPreset(preset);
    controllerRef.current?.setCameraPreset(preset);
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
    if (!next) {
      soundEngine.unlock();
      soundEngine.playClick();
    }
  }, [muted]);

  const handleTogglePause = useCallback(() => {
    soundEngine.playClick();
    setPhase((prev) =>
      prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev,
    );
  }, []);

  const handleSelectPromotion = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromo) return;
      const { from, to } = pendingPromo;
      setPendingPromo(null);
      executeChessMove(from, to, piece);
    },
    [pendingPromo, executeChessMove],
  );

  // Online Lobby Handlers
  const handleSignInGoogle = useCallback(async () => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setOnlineError(
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.',
      );
    } finally {
      setOnlineBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      await signOut(auth);
    } finally {
      setOnlineBusy(false);
    }
  }, []);

  const handleQuickMatch = useCallback(async () => {
    if (!user) return;
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const { roomId, myColor } = await findOrCreateQuickMatch(user);
      enterOnlineRoom(roomId, myColor);
    } catch (err) {
      setOnlineError(
        err instanceof Error ? err.message : 'Gagal mencari lawan acak.',
      );
    } finally {
      setOnlineBusy(false);
    }
  }, [user, enterOnlineRoom]);

  const handleCreatePrivateRoom = useCallback(async () => {
    if (!user) return;
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const roomId = await createRoom(user, false);
      enterOnlineRoom(roomId, 'w');
    } catch (err) {
      setOnlineError(
        err instanceof Error ? err.message : 'Gagal membuat room baru.',
      );
    } finally {
      setOnlineBusy(false);
    }
  }, [user, enterOnlineRoom]);

  const handleJoinByCode = useCallback(
    async (code: string) => {
      if (!user) return;
      setOnlineBusy(true);
      setOnlineError(null);
      try {
        const { roomId, myColor } = await joinRoomByCode(user, code);
        enterOnlineRoom(roomId, myColor);
      } catch (err) {
        setOnlineError(
          err instanceof Error ? err.message : 'Gagal bergabung ke room.',
        );
      } finally {
        setOnlineBusy(false);
      }
    },
    [user, enterOnlineRoom],
  );

  const handleResignOnline = useCallback(async () => {
    if (!onlineRoomId || !myOnlineColor) return;
    try {
      await resignOnlineMatch(onlineRoomId, myOnlineColor);
    } catch {
      // Errors are surfaced via Firestore error boundary if fatal
    }
  }, [onlineRoomId, myOnlineColor]);

  const handleCancelWaitingOnline = useCallback(async () => {
    if (onlineRoomId && onlineRoom?.status === 'waiting') {
      try {
        await abandonWaitingRoom(onlineRoomId);
      } catch {
        // Ignore if opponent joined just as cancel was clicked
      }
    }
    handleBackToTitle();
  }, [onlineRoomId, onlineRoom?.status, handleBackToTitle]);

  // Keyboard shortcuts: Enter/Space on Title -> Start AI, Esc during Play -> Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (onlineLobbyOpen) {
        if (e.code === 'Escape' && !onlineBusy) {
          setOnlineLobbyOpen(false);
        }
        return;
      }
      if (phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startNewGame('ai');
      } else if (
        (phase === 'playing' || phase === 'paused') &&
        e.code === 'Escape'
      ) {
        e.preventDefault();
        handleTogglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, onlineLobbyOpen, onlineBusy, startNewGame, handleTogglePause]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#463170]">
      <ChessCanvas
        onControllerReady={handleControllerReady}
        onSquareClick={handleSquareClick}
      />

      {phase === 'title' ? (
        <TitleScreen
          difficulty={difficulty}
          onDifficultyChange={(d) => {
            soundEngine.unlock();
            soundEngine.playClick();
            setDifficulty(d);
          }}
          onStartGame={(m) => {
            if (m === 'ai' || m === 'local') startNewGame(m);
          }}
          onOpenOnlineLobby={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            setOnlineError(null);
            setOnlineLobbyOpen(true);
          }}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      ) : (
        <GameHUD
          phase={phase}
          mode={mode}
          difficulty={difficulty}
          aiThinking={aiThinking}
          status={status}
          cameraPreset={cameraPreset}
          muted={muted}
          canUndo={canUndo}
          pendingPromotion={pendingPromo !== null}
          onlineRoom={onlineRoom}
          myOnlineColor={myOnlineColor}
          onSelectCamera={handleSelectCamera}
          onUndo={handleUndo}
          onHint={handleHint}
          onRestart={handleRestart}
          onResignOnline={() => void handleResignOnline()}
          onCancelWaitingOnline={() => void handleCancelWaitingOnline()}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onBackToTitle={handleBackToTitle}
          onSelectPromotion={handleSelectPromotion}
        />
      )}

      <OnlineLobbyModal
        open={onlineLobbyOpen}
        authReady={authReady}
        user={user}
        busy={onlineBusy}
        errorMsg={onlineError}
        onClose={() => setOnlineLobbyOpen(false)}
        onSignInGoogle={() => void handleSignInGoogle()}
        onSignOut={() => void handleSignOut()}
        onQuickMatch={() => void handleQuickMatch()}
        onCreatePrivateRoom={() => void handleCreatePrivateRoom()}
        onJoinByCode={(code) => void handleJoinByCode(code)}
      />
    </main>
  );
}
