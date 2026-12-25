import { useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Flag,
  Lightbulb,
  Pause,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
  Trophy,
  Crown,
} from 'lucide-react';
import type {
  AIDifficulty,
  CameraPreset,
  ChessRoomData,
  GameMode,
  GamePhase,
  GameStatusInfo,
  PieceColor,
  PieceType,
  PromotionPiece,
} from '../types/chess';

interface GameHUDProps {
  phase: GamePhase;
  mode: GameMode;
  difficulty: AIDifficulty;
  aiThinking: boolean;
  status: GameStatusInfo;
  cameraPreset: CameraPreset;
  muted: boolean;
  canUndo: boolean;
  pendingPromotion: boolean;
  onlineRoom: ChessRoomData | null;
  myOnlineColor: PieceColor | null;
  onSelectCamera: (preset: CameraPreset) => void;
  onUndo: () => void;
  onHint: () => void;
  onRestart: () => void;
  onResignOnline: () => void;
  onCancelWaitingOnline: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onBackToTitle: () => void;
  onSelectPromotion: (piece: PromotionPiece) => void;
}

const PIECE_UNICODE: Record<PieceType, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  k: '♚',
};

const CAMERA_OPTIONS: { id: CameraPreset; label: string }[] = [
  { id: 'classic', label: 'Klasik' },
  { id: 'cinematic', label: 'Sinematik' },
  { id: 'top', label: 'Atas' },
  { id: 'black', label: 'Sisi Hitam' },
];

const PROMO_OPTIONS: { id: PromotionPiece; label: string; icon: string }[] = [
  { id: 'q', label: 'Ratu', icon: '♛' },
  { id: 'r', label: 'Benteng', icon: '♜' },
  { id: 'b', label: 'Menteri', icon: '♝' },
  { id: 'n', label: 'Kuda', icon: '♞' },
];

export function GameHUD({
  phase,
  mode,
  difficulty,
  aiThinking,
  status,
  cameraPreset,
  muted,
  canUndo,
  pendingPromotion,
  onlineRoom,
  myOnlineColor,
  onSelectCamera,
  onUndo,
  onHint,
  onRestart,
  onResignOnline,
  onCancelWaitingOnline,
  onToggleMute,
  onTogglePause,
  onBackToTitle,
  onSelectPromotion,
}: GameHUDProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const isOnline = mode === 'online' && onlineRoom !== null;
  const isWaitingOnline = isOnline && onlineRoom.status === 'waiting';
  const isMyOnlineTurn =
    isOnline && onlineRoom.status === 'playing' && status.turn === myOnlineColor;

  const turnLabel = isOnline
    ? isWaitingOnline
      ? 'Menunggu Lawan...'
      : isMyOnlineTurn
        ? 'Giliran Anda!'
        : `Giliran ${status.turn === 'w' ? onlineRoom.hostName : onlineRoom.guestName || 'Lawan'}`
    : status.turn === 'w'
      ? 'Pasukan Putih'
      : 'Pasukan Hitam';

  const handleCopyRoomId = () => {
    if (!onlineRoom) return;
    void navigator.clipboard?.writeText(onlineRoom.roomId);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const winnerTitle = (() => {
    if (isOnline && onlineRoom.winner) {
      if (onlineRoom.winner === 'draw') return 'Pertandingan Seri!';
      return onlineRoom.winner === myOnlineColor
        ? 'Anda Menang!'
        : 'Lawan Menang!';
    }
    return status.winner === 'w'
      ? 'Pasukan Putih Menang!'
      : status.winner === 'b'
        ? 'Pasukan Hitam Menang!'
        : 'Pertandingan Seri!';
  })();

  const winnerSubtitle = (() => {
    if (isOnline && onlineRoom.endReason === 'resign') {
      return onlineRoom.winner === myOnlineColor
        ? 'Lawan memilih menyerah dari pertandingan.'
        : 'Anda memilih menyerah dari pertandingan.';
    }
    if (status.isCheckmate) {
      return 'Skakmat! Raja lawan berhasil dikepung di medan kerajaan.';
    }
    if (status.isStalemate) {
      return 'Pat (Stalemate) — tidak ada langkah legal tersisa.';
    }
    return 'Pertandingan berakhir seri berdasarkan aturan resmi catur.';
  })();

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Perimeter Status Cluster (Low-Occlusion) */}
      <div className="flex items-start justify-between gap-3">
        {/* Turn & Match Status */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-3 rounded-xl bg-[#553d82]/94 border border-[#d8b4fe]/55 px-3.5 py-2 shadow-lg">
            <div
              className={`w-3.5 h-3.5 rounded-sm border ${
                status.turn === 'w'
                  ? 'bg-amber-100 border-amber-300'
                  : 'bg-rose-700 border-amber-400'
              }`}
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold text-white">
                  {aiThinking ? 'AI Sedang Berpikir...' : turnLabel}
                </span>
                {status.isCheck && !status.isCheckmate && (
                  <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    SKAK!
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-violet-100 tabular-nums">
                <span>Langkah #{status.moveNumber}</span>
                <span>·</span>
                {isOnline ? (
                  <>
                    <span className="text-sky-200 font-semibold">
                      Anda: {myOnlineColor === 'w' ? 'Putih' : 'Hitam'}
                    </span>
                    <span>·</span>
                    <span className="text-amber-200 font-bold tracking-wider">
                      ID: {onlineRoom.roomId}
                    </span>
                  </>
                ) : (
                  <span>
                    {mode === 'ai'
                      ? `Vs AI (${difficulty === 'easy' ? 'Santai' : difficulty === 'medium' ? 'Pintar' : 'Master'})`
                      : '2 Pemain Lokal'}
                  </span>
                )}
                {status.lastMoveLabel && (
                  <>
                    <span>·</span>
                    <span className="text-amber-200 font-semibold">
                      {status.lastMoveLabel}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Captured Pieces Compact Strip */}
          {(status.capturedByWhite.length > 0 ||
            status.capturedByBlack.length > 0) && (
            <div className="flex items-center gap-3 rounded-lg bg-[#553d82]/90 border border-[#c4b5fd]/45 px-3 py-1 text-xs shadow">
              {status.capturedByWhite.length > 0 && (
                <div className="flex items-center gap-0.5 text-amber-200">
                  <span className="text-[10px] text-violet-200 mr-1">Putih:</span>
                  {status.capturedByWhite.map((t, idx) => (
                    <span key={idx}>{PIECE_UNICODE[t]}</span>
                  ))}
                  {status.whiteAdvantage > 0 && (
                    <span className="ml-1 text-[11px] font-bold text-emerald-300 tabular-nums">
                      +{status.whiteAdvantage}
                    </span>
                  )}
                </div>
              )}
              {status.capturedByBlack.length > 0 && (
                <div className="flex items-center gap-0.5 text-rose-200">
                  <span className="text-[10px] text-violet-200 mr-1">Hitam:</span>
                  {status.capturedByBlack.map((t, idx) => (
                    <span key={idx}>{PIECE_UNICODE[t]}</span>
                  ))}
                  {status.whiteAdvantage < 0 && (
                    <span className="ml-1 text-[11px] font-bold text-rose-200 tabular-nums">
                      +{Math.abs(status.whiteAdvantage)}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            className="flex items-center justify-center w-10 h-10 rounded-xl bg-[#553d82]/94 border border-[#d8b4fe]/55 hover:border-amber-300/75 text-white transition-colors cursor-pointer shrink-0"
            title={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
            aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-300" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-200" />
            )}
          </button>
          <button
            type="button"
            onClick={onTogglePause}
            className="flex items-center gap-1.5 h-10 px-3 rounded-xl bg-[#553d82]/94 border border-[#d8b4fe]/55 hover:border-amber-300/75 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Menu / Jeda (Esc)"
          >
            <Pause className="w-4 h-4 text-amber-200" />
            <span className="hidden sm:inline">Menu</span>
          </button>
        </div>
      </div>

      {/* Waiting Room Floating Card (when waiting for online opponent) */}
      {isWaitingOnline && onlineRoom && phase === 'playing' && (
        <div className="self-center pointer-events-auto w-full max-w-sm rounded-2xl bg-[#553d82]/95 border border-[#d8b4fe]/60 px-5 py-4 shadow-2xl text-center">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
            {onlineRoom.isPublicMatch
              ? 'Mencari Lawan Acak...'
              : 'Menunggu Teman Bergabung'}
          </div>
          <div className="mt-1.5 flex items-center justify-center gap-2">
            <span className="font-display text-2xl font-bold tracking-[0.22em] text-amber-200">
              {onlineRoom.roomId}
            </span>
            <button
              type="button"
              onClick={handleCopyRoomId}
              className="flex items-center gap-1 rounded-lg bg-[#6a4ea1] hover:bg-[#7b5db5] border border-[#ddd6fe]/50 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer transition whitespace-nowrap shrink-0"
              title="Salin Kode Room"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-amber-200" />
                  <span>Salin</span>
                </>
              )}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-violet-100">
            {onlineRoom.isPublicMatch
              ? 'Pemain lain yang menekan "Cari Lawan Acak" akan langsung masuk ke room ini.'
              : 'Bagikan kode 6 huruf/angka di atas kepada teman untuk langsung bertanding.'}
          </p>
          <button
            type="button"
            onClick={onCancelWaitingOnline}
            className="mt-3 rounded-xl bg-[#422e69] hover:bg-[#6a4ea1] border border-[#c4b5fd]/45 px-4 py-1.5 text-xs font-semibold text-violet-100 cursor-pointer transition whitespace-nowrap"
          >
            Batalkan &amp; Kembali
          </button>
        </div>
      )}

      {/* Bottom Center Collapsible Control Dock */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto flex items-center gap-1.5 rounded-t-xl bg-[#553d82]/94 border border-b-0 border-[#d8b4fe]/55 px-3.5 py-1 text-[11px] font-semibold text-amber-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Tampilkan Kontrol</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Sembunyikan Kontrol</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-2xl bg-[#553d82]/94 border border-[#d8b4fe]/55 px-3.5 py-2.5 shadow-2xl max-w-[95vw]">
            {/* Camera Presets */}
            <div className="flex items-center gap-1 rounded-xl bg-[#422e69] p-1 border border-[#c4b5fd]/40">
              <Camera className="w-3.5 h-3.5 text-amber-200 ml-1.5 mr-1 hidden sm:block" />
              {CAMERA_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectCamera(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    cameraPreset === opt.id
                      ? 'bg-amber-300 text-[#2e1b4d] shadow'
                      : 'text-violet-100 hover:text-white hover:bg-[#6a4fa3]/60'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="h-6 w-px bg-[#c4b5fd]/35 hidden sm:block" />

            {/* Game Actions */}
            {isOnline ? (
              <div className="flex items-center gap-1.5">
                {onlineRoom.status === 'playing' && (
                  <button
                    type="button"
                    onClick={onResignOnline}
                    className="flex items-center gap-1.5 rounded-xl bg-rose-700/85 hover:bg-rose-600 border border-rose-300/50 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Flag className="w-3.5 h-3.5 text-rose-200" />
                    <span>Menyerah</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={!canUndo || aiThinking}
                  className="flex items-center gap-1.5 rounded-xl bg-[#6a4ea1] hover:bg-[#7b5db5] disabled:opacity-40 disabled:cursor-not-allowed border border-[#ddd6fe]/45 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Urungkan Langkah"
                >
                  <Undo2 className="w-3.5 h-3.5 text-sky-200" />
                  <span>Urungkan</span>
                </button>

                <button
                  type="button"
                  onClick={onHint}
                  disabled={aiThinking || phase !== 'playing'}
                  className="flex items-center gap-1.5 rounded-xl bg-[#6a4ea1] hover:bg-[#7b5db5] disabled:opacity-40 disabled:cursor-not-allowed border border-[#ddd6fe]/45 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Tampilkan Petunjuk Langkah Terbaik"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-200" />
                  <span>Petunjuk</span>
                </button>

                <button
                  type="button"
                  onClick={onRestart}
                  className="flex items-center gap-1.5 rounded-xl bg-[#6a4ea1] hover:bg-[#7b5db5] border border-[#ddd6fe]/45 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Mulai Ulang Permainan"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-200" />
                  <span>Ulang</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pawn Promotion Picker Modal */}
      {pendingPromotion && (
        <div className="fixed inset-0 z-30 pointer-events-auto flex items-center justify-center bg-[#2b1a4a]/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#553d82] border border-[#d8b4fe]/60 p-6 shadow-2xl text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-amber-300/20 border border-amber-300/50 mb-3">
              <Crown className="w-6 h-6 text-amber-200" />
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Promosi Pion!
            </h2>
            <p className="mt-1 text-xs text-violet-100">
              Pilih kostum pahlawan baru untuk pion yang berhasil mencapai ujung papan:
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {PROMO_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectPromotion(opt.id)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#6a4ea1] hover:bg-amber-300 hover:text-[#2e1b4d] border border-[#ddd6fe]/50 py-3 px-4 font-display font-bold text-sm text-white transition cursor-pointer whitespace-nowrap"
                >
                  <span className="text-xl">{opt.icon}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-30 pointer-events-auto flex items-center justify-center bg-[#2b1a4a]/65 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#553d82] border border-[#d8b4fe]/60 p-6 shadow-2xl text-center">
            <h2 className="font-display text-2xl font-bold text-white">
              Menu Permainan
            </h2>
            <p className="mt-1 text-xs text-violet-100">
              {isOnline
                ? `Room Online ${onlineRoom.roomId}`
                : `Kerajaan Catur 3D · Langkah #${status.moveNumber}`}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full rounded-xl bg-amber-300 hover:bg-amber-200 text-[#2e1b4d] font-display font-bold py-2.5 cursor-pointer transition whitespace-nowrap"
              >
                Lanjutkan Main
              </button>
              {!isOnline && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full rounded-xl bg-[#6a4ea1] hover:bg-[#7b5db5] border border-[#ddd6fe]/45 text-white font-semibold py-2.5 cursor-pointer transition whitespace-nowrap"
                >
                  Mulai Pertandingan Baru
                </button>
              )}
              {isOnline && onlineRoom.status === 'playing' && (
                <button
                  type="button"
                  onClick={onResignOnline}
                  className="w-full rounded-xl bg-rose-700/85 hover:bg-rose-600 border border-rose-300/50 text-white font-semibold py-2.5 cursor-pointer transition whitespace-nowrap"
                >
                  Menyerah &amp; Akhiri Match
                </button>
              )}
              <button
                type="button"
                onClick={isWaitingOnline ? onCancelWaitingOnline : onBackToTitle}
                className="w-full rounded-xl bg-[#422e69] hover:bg-[#5e4491] border border-[#c4b5fd]/45 text-violet-100 font-semibold py-2.5 cursor-pointer transition whitespace-nowrap"
              >
                Kembali ke Layar Utama
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over / Victory Modal */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-30 pointer-events-auto flex items-center justify-center bg-[#2b1a4a]/65 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#553d82] border border-[#d8b4fe]/65 p-6 shadow-2xl text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-300/20 border border-amber-300/50 mb-3">
              <Trophy className="w-7 h-7 text-amber-200" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {winnerTitle}
            </h2>
            <p className="mt-1.5 text-sm text-violet-100">
              {winnerSubtitle}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              {!isOnline && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full rounded-xl bg-amber-300 hover:bg-amber-200 text-[#2e1b4d] font-display font-bold py-2.5 cursor-pointer transition whitespace-nowrap"
                >
                  Main Lagi
                </button>
              )}
              <button
                type="button"
                onClick={onBackToTitle}
                className="w-full rounded-xl bg-[#6a4ea1] hover:bg-[#7b5db5] border border-[#ddd6fe]/45 text-white font-semibold py-2.5 cursor-pointer transition whitespace-nowrap"
              >
                Kembali ke Layar Utama
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
