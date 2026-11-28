import { Gift, RotateCw, X } from 'lucide-react';
import { WheelSlice } from '../types/roleta';

interface RevealModalProps {
  winner: WheelSlice | null;
  onClose: () => void;
  onSpinAgain: () => void;
}

export function RevealModal({ winner, onClose, onSpinAgain }: RevealModalProps) {
  if (!winner) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reveal-title"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-amber-400/35 bg-[#161a22] p-6 text-center text-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar resultado"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/30 bg-red-700 text-amber-300">
          <Gift className="h-7 w-7" />
        </div>

        <p className="mt-4 text-xs font-medium text-amber-300">Desafio sorteado</p>
        <h2
          id="reveal-title"
          className="mt-2 font-display text-2xl font-bold leading-snug text-white [text-wrap:balance]"
        >
          {winner.label}
        </h2>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={onSpinAgain}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Girar novamente
          </button>
        </div>
      </div>
    </div>
  );
}
