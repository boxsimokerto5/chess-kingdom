import { Cpu, Globe, Users, Volume2, VolumeX, Play } from 'lucide-react';
import type { AIDifficulty, GameMode } from '../types/chess';

interface TitleScreenProps {
  difficulty: AIDifficulty;
  onDifficultyChange: (d: AIDifficulty) => void;
  onStartGame: (mode: GameMode) => void;
  onOpenOnlineLobby: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

const DIFF_LABELS: { id: AIDifficulty; label: string }[] = [
  { id: 'easy', label: 'Santai' },
  { id: 'medium', label: 'Pintar' },
  { id: 'hard', label: 'Master' },
];

export function TitleScreen({
  difficulty,
  onDifficultyChange,
  onStartGame,
  onOpenOnlineLobby,
  muted,
  onToggleMute,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-8">
      {/* Top Bar: Subtle Audio Toggle only so 3D Arena shines */}
      <div className="flex items-start justify-between">
        <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-xl bg-[#553d82]/94 border border-[#d8b4fe]/55 px-3.5 py-2 shadow-lg">
          <svg
            width="28"
            height="28"
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6 26L8 13L13.5 18L18 9L22.5 18L28 13L30 26H6Z"
              fill="#FBBF24"
              stroke="#FEF08A"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <rect x="6" y="28" width="24" height="3.5" rx="1.5" fill="#D97706" />
            <circle cx="18" cy="7.5" r="2" fill="#38BDF8" />
          </svg>
          <div>
            <div className="font-display text-sm font-bold tracking-wide text-amber-200 leading-tight">
              KERAJAAN CATUR 3D
            </div>
            <div className="text-[11px] text-violet-100 leading-tight">
              Edisi Kartun Kerajaan HD
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto flex items-center gap-2 rounded-xl bg-[#553d82]/94 border border-[#d8b4fe]/55 hover:border-amber-300/75 px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-rose-300" />
          ) : (
            <Volume2 className="w-4 h-4 text-amber-200" />
          )}
          <span>{muted ? 'Suara Mati' : 'Suara Aktif'}</span>
        </button>
      </div>

      {/* Bottom Hero Lockup leaving center 3D board and characters wide open */}
      <div className="flex flex-col items-center gap-3.5 mb-1">
        <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#553d82]/94 border border-[#d8b4fe]/55 px-5 py-5 sm:px-7 sm:py-6 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white drop-shadow text-balance">
              Kerajaan <span className="text-amber-200">Catur 3D</span>
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-violet-100">
              Pasukan kartun 3D berkostum kerajaan lengkap dengan animasi &amp; efek suara
            </p>

            {/* Difficulty selector for AI */}
            <div className="mt-4 flex items-center gap-1.5 rounded-xl bg-[#422e69] p-1 border border-[#c4b5fd]/40">
              <span className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-violet-200 whitespace-nowrap">
                Level AI
              </span>
              {DIFF_LABELS.map((item) => {
                const active = difficulty === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onDifficultyChange(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-amber-300 text-[#2e1b4d] shadow'
                        : 'text-violet-100 hover:text-white hover:bg-[#6a4fa3]/60'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Primary CTAs */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full">
              <button
                type="button"
                onClick={() => onStartGame('ai')}
                className="flex items-center justify-center gap-2 rounded-xl bg-amber-300 hover:bg-amber-200 active:scale-[0.99] text-[#2e1b4d] font-display font-bold text-sm sm:text-base px-4 py-3 shadow-lg transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-[#2e1b4d]" />
                <span>Lawan AI</span>
                <Cpu className="w-4 h-4 opacity-75" />
              </button>

              <button
                type="button"
                onClick={() => onStartGame('local')}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#6a4ea1] hover:bg-[#7b5db5] border border-[#ddd6fe]/50 text-white font-display font-bold text-sm sm:text-base px-4 py-3 shadow-lg transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Users className="w-4 h-4 text-sky-200" />
                <span>2P Lokal</span>
              </button>

              <button
                type="button"
                onClick={onOpenOnlineLobby}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#5c4391] hover:bg-[#6e52ab] border border-emerald-300/55 text-white font-display font-bold text-sm sm:text-base px-4 py-3 shadow-lg transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Globe className="w-4 h-4 text-emerald-200" />
                <span>2P Online</span>
              </button>
            </div>
          </div>
        </div>

        {/* Single Flat Control-Hint Line */}
        <div className="rounded-lg bg-[#4b3575]/92 border border-[#d8b4fe]/45 px-3.5 py-1.5 text-[11px] sm:text-xs text-violet-100 text-center">
          Klik Bidak untuk Memilih · Klik Kotak Hijau untuk Jalan · Seret untuk Putar Kamera · Spasi Mulai
        </div>
      </div>
    </div>
  );
}
