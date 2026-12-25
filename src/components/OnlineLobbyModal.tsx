import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Globe,
  Hash,
  LogIn,
  LogOut,
  PlusCircle,
  Shuffle,
  X,
} from 'lucide-react';
import { normalizeRoomCode } from '../firebase/onlineChess';

interface OnlineLobbyModalProps {
  open: boolean;
  authReady: boolean;
  user: User | null;
  busy: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onQuickMatch: () => void;
  onCreatePrivateRoom: () => void;
  onJoinByCode: (code: string) => void;
}

export function OnlineLobbyModal({
  open,
  authReady,
  user,
  busy,
  errorMsg,
  onClose,
  onSignInGoogle,
  onSignOut,
  onQuickMatch,
  onCreatePrivateRoom,
  onJoinByCode,
}: OnlineLobbyModalProps) {
  const [roomCodeInput, setRoomCodeInput] = useState('');

  if (!open) return null;

  const handleSubmitJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (roomCodeInput.length === 6 && !busy) {
      onJoinByCode(roomCodeInput);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#2b1a4a]/65 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#553d82] border border-[#d8b4fe]/60 p-5 sm:p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-violet-300/20 border border-violet-200/50">
              <Globe className="w-5 h-5 text-violet-100" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                2 Pemain Online
              </h2>
              <p className="text-[11px] text-violet-100 leading-tight">
                Cari lawan acak atau main pakai Kode ID
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#422e69] hover:bg-[#6a4ea1] border border-[#c4b5fd]/40 text-violet-100 cursor-pointer transition shrink-0"
            aria-label="Tutup Lobi Online"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Gate */}
        {!authReady ? (
          <div className="py-10 text-center text-sm text-violet-100">
            Menyiapkan koneksi online...
          </div>
        ) : !user ? (
          <div className="mt-5 rounded-xl bg-[#422e69] border border-[#c4b5fd]/45 p-5 text-center">
            <p className="text-sm text-violet-100">
              Masuk dengan akun Google untuk bermain 2 pemain secara real-time dengan teman atau lawan acak.
            </p>
            <button
              type="button"
              onClick={onSignInGoogle}
              disabled={busy}
              className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl bg-amber-300 hover:bg-amber-200 disabled:opacity-50 text-[#2e1b4d] font-display font-bold py-3 px-4 shadow-lg cursor-pointer transition whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>{busy ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Signed-in Player Bar */}
            <div className="flex items-center justify-between rounded-xl bg-[#422e69] border border-[#c4b5fd]/45 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-violet-200 font-semibold">
                  Pemain Aktif
                </div>
                <div className="text-sm font-bold text-amber-200 truncate">
                  {user.displayName || 'Kesatria'}
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                disabled={busy}
                className="flex items-center gap-1.5 rounded-lg bg-[#6a4ea1] hover:bg-[#7b5db5] border border-[#ddd6fe]/40 px-2.5 py-1.5 text-xs text-white cursor-pointer transition whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>

            {/* Mode 1: Cari Lawan Acak (Quick Match) */}
            <button
              type="button"
              onClick={onQuickMatch}
              disabled={busy}
              className="w-full flex items-center justify-between rounded-xl bg-amber-300 hover:bg-amber-200 disabled:opacity-50 text-[#2e1b4d] px-4 py-3.5 shadow-lg cursor-pointer transition"
            >
              <div className="flex items-center gap-3 text-left">
                <Shuffle className="w-5 h-5 shrink-0" />
                <div>
                  <div className="font-display font-bold text-sm">
                    Cari Lawan Acak (Quick Match)
                  </div>
                  <div className="text-[11px] font-medium text-[#4a2e7a]">
                    Otomatis pasangkan dengan pemain lain yang sedang antre
                  </div>
                </div>
              </div>
            </button>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-[#c4b5fd]/40" />
              <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-violet-200 whitespace-nowrap">
                Atau Main Pakai Kode ID
              </span>
              <div className="flex-grow border-t border-[#c4b5fd]/40" />
            </div>

            {/* Mode 2: Kode Room (Buat / Gabung) */}
            <div className="space-y-3 rounded-xl bg-[#422e69] border border-[#c4b5fd]/45 p-3.5">
              <button
                type="button"
                onClick={onCreatePrivateRoom}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#6a4ea1] hover:bg-[#7b5db5] disabled:opacity-50 border border-[#ddd6fe]/50 text-white font-display font-bold text-sm py-2.5 px-4 cursor-pointer transition whitespace-nowrap"
              >
                <PlusCircle className="w-4 h-4 text-amber-200" />
                <span>Buat Room &amp; Dapatkan Kode ID</span>
              </button>

              <form onSubmit={handleSubmitJoin} className="flex gap-2">
                <div className="relative flex-1">
                  <Hash className="w-4 h-4 text-violet-200 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) =>
                      setRoomCodeInput(normalizeRoomCode(e.target.value))
                    }
                    placeholder="Kode 6 digit (mis. K7M9P2)"
                    maxLength={6}
                    disabled={busy}
                    className="w-full rounded-xl bg-[#362459] border border-[#c4b5fd]/50 focus:border-amber-300 outline-none pl-9 pr-3 py-2.5 text-sm font-bold tracking-widest text-white placeholder:font-normal placeholder:tracking-normal placeholder:text-violet-300/60 uppercase"
                  />
                </div>
                <button
                  type="submit"
                  disabled={roomCodeInput.length !== 6 || busy}
                  className="rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed text-[#1c1033] font-display font-bold text-sm px-4 py-2.5 cursor-pointer transition whitespace-nowrap shrink-0"
                >
                  Gabung
                </button>
              </form>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-xl bg-rose-500/20 border border-rose-300/50 px-3.5 py-2 text-xs text-rose-100">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
