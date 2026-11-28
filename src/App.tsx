import { useCallback, useEffect, useRef, useState } from 'react';
import { Settings, Volume2, VolumeX } from 'lucide-react';
import {
  RoletaCameraPreset,
  RoletaViewport,
  RoletaViewportHandle,
} from './three/RoletaViewport';
import { DEFAULT_WHEEL_SLICES, WheelSlice } from './types/roleta';
import { roletaAudio } from './three/roletaAudio';
import { RevealModal } from './components/RevealModal';
import { SettingsModal } from './components/SettingsModal';

export default function App() {
  const viewportRef = useRef<RoletaViewportHandle | null>(null);

  const [slices, setSlices] = useState<WheelSlice[]>(DEFAULT_WHEEL_SLICES);
  const [isSpinning, setIsSpinning] = useState(false);
  const [winner, setWinner] = useState<WheelSlice | null>(null);
  const [activeCamera, setActiveCamera] = useState<RoletaCameraPreset>('front');
  const [muted, setMuted] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);

  const handleSpin = useCallback(() => {
    setWinner(null);
    viewportRef.current?.spin();
  }, []);

  const handleSpinStart = useCallback(() => {
    setIsSpinning(true);
  }, []);

  const handleSpinComplete = useCallback((result: WheelSlice) => {
    setIsSpinning(false);
    setWinner(result);
  }, []);

  const handleCameraChange = useCallback((preset: RoletaCameraPreset) => {
    setActiveCamera(preset);
    roletaAudio.playUiClick();
    viewportRef.current?.setCameraPreset(preset);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      roletaAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleExportGlb = useCallback(async () => {
    if (exportingGlb) return;
    setExportingGlb(true);
    try {
      await viewportRef.current?.exportGlb();
    } finally {
      setExportingGlb(false);
    }
  }, [exportingGlb]);

  const handleExportPng = useCallback(() => {
    viewportRef.current?.exportPng();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen || winner) {
        if (e.key === 'Escape') {
          setSettingsOpen(false);
          setWinner(null);
        }
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleSpin();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSpin, settingsOpen, winner]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#06151c] text-slate-100 select-none">
      {/* Full-viewport 3D Christmas Wheel Diorama */}
      <RoletaViewport
        ref={viewportRef}
        slices={slices}
        onSpinStart={handleSpinStart}
        onSpinComplete={handleSpinComplete}
      />

      {/* Minimal Top Bar matching screenshot's clean Sound + Settings buttons */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-center justify-between gap-6 px-6 py-4">
        <div className="pointer-events-auto flex items-baseline gap-3">
          <h1 className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
            Roleta Natalina
          </h1>
          <span className="text-white/30" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-medium text-slate-200/80 whitespace-nowrap shrink-0 tabular-nums">
            {isSpinning ? 'Girando…' : `${slices.length} desafios`}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Ativar som' : 'Silenciar som'}
            title={muted ? 'Ativar som' : 'Silenciar som'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-400/50 bg-[#7c1616] text-amber-100 shadow-lg transition-colors hover:bg-[#991b1b] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Abrir configurações"
            title="Configurações"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-400/50 bg-[#7c1616] text-amber-100 shadow-lg transition-colors hover:bg-[#991b1b] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Result Reveal Modal */}
      <RevealModal
        winner={winner}
        onClose={() => setWinner(null)}
        onSpinAgain={handleSpin}
      />

      {/* Unified Settings Menu (Itens da Roleta, Câmera & Foto, Blender & .GLB) */}
      <SettingsModal
        open={settingsOpen}
        slices={slices}
        activeCamera={activeCamera}
        exportingGlb={exportingGlb}
        onClose={() => setSettingsOpen(false)}
        onUpdateSlices={setSlices}
        onRestoreDefaults={() => setSlices(DEFAULT_WHEEL_SLICES)}
        onSelectCamera={handleCameraChange}
        onExportPng={handleExportPng}
        onExportGlb={handleExportGlb}
      />
    </div>
  );
}
