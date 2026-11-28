import { useState } from 'react';
import { Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { FESTIVE_PALETTE, WheelSlice } from '../types/roleta';

interface SliceEditorModalProps {
  open: boolean;
  slices: WheelSlice[];
  onClose: () => void;
  onUpdateSlices: (next: WheelSlice[]) => void;
  onRestoreDefaults: () => void;
}

export function SliceEditorModal({
  open,
  slices,
  onClose,
  onUpdateSlices,
  onRestoreDefaults,
}: SliceEditorModalProps) {
  const [newLabel, setNewLabel] = useState('');

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    const paletteItem = FESTIVE_PALETTE[slices.length % FESTIVE_PALETTE.length];
    onUpdateSlices([
      ...slices,
      {
        id: `item-${Date.now()}`,
        label: trimmed,
        color: paletteItem.bg,
        textColor: paletteItem.text,
      },
    ]);
    setNewLabel('');
  };

  const handleRemove = (id: string) => {
    if (slices.length <= 2) return;
    onUpdateSlices(slices.filter((s) => s.id !== id));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="editor-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-white/10 bg-[#14171f] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 id="editor-title" className="font-display text-lg font-semibold text-white">
            Itens da Roleta ({slices.length})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2 border-b border-white/10 px-6 py-3.5">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Ex: Cantar música natalina..."
            maxLength={60}
            className="flex-1 rounded-lg border border-white/10 bg-[#0c0e12] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newLabel.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar
          </button>
        </form>

        <div className="flex-1 space-y-2 overflow-y-auto px-6 py-4">
          {slices.map((slice) => (
            <div
              key={slice.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#10131a] px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate text-sm text-slate-100">{slice.label}</span>
              </div>
              <button
                type="button"
                onClick={() => handleRemove(slice.id)}
                disabled={slices.length <= 2}
                title={slices.length <= 2 ? 'Mínimo de 2 itens' : 'Remover item'}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-500/15 hover:text-red-300 disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-[#10131a] px-6 py-3.5">
          <button
            type="button"
            onClick={onRestoreDefaults}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 transition-colors hover:text-amber-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Itens Natalinos
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
