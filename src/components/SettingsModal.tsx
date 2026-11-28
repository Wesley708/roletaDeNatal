import { useState } from 'react';
import {
  Box,
  Camera,
  Check,
  Copy,
  Download,
  Plus,
  RotateCcw,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { FESTIVE_PALETTE, WheelSlice } from '../types/roleta';
import { RoletaCameraPreset } from '../three/RoletaViewport';

interface SettingsModalProps {
  open: boolean;
  slices: WheelSlice[];
  activeCamera: RoletaCameraPreset;
  exportingGlb: boolean;
  onClose: () => void;
  onUpdateSlices: (next: WheelSlice[]) => void;
  onRestoreDefaults: () => void;
  onSelectCamera: (preset: RoletaCameraPreset) => void;
  onExportPng: () => void;
  onExportGlb: () => void;
}

type SettingsTab = 'items' | 'camera' | 'blender';

const CAMERA_OPTIONS: Array<{ id: RoletaCameraPreset; label: string; desc: string }> = [
  { id: 'front', label: 'Frontal', desc: 'Enquadramento clássico da roleta' },
  { id: 'studio', label: 'Estúdio', desc: 'Ângulo diagonal destacando profundidade 3D' },
  { id: 'elves', label: 'Duendes', desc: 'Foco nos personagens e trenó à esquerda' },
];

const ROLETA_BPY_SCRIPT = `import math
import bpy

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, color, roughness=0.35, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat

def build_roleta_blender():
    clear_scene()
    walnut = make_mat("Nogueira", (0.11, 0.06, 0.04, 1.0), roughness=0.52)
    brass = make_mat("LataoPolido", (0.82, 0.62, 0.2, 1.0), roughness=0.2, metallic=0.94)
    red_enamel = make_mat("EsmalteVermelho", (0.72, 0.1, 0.12, 1.0), roughness=0.38)
    green_enamel = make_mat("EsmalteVerde", (0.04, 0.44, 0.22, 1.0), roughness=0.45)
    snow_mat = make_mat("NeveFresca", (0.78, 0.84, 0.9, 1.0), roughness=0.9)
    bulb_warm = make_mat("Lampada", (1.0, 0.85, 0.45, 1.0), 0.2, 0.0, (1.0, 0.78, 0.35, 1.0), 4.5)

    bpy.ops.mesh.primitive_torus_add(major_radius=3.15, minor_radius=0.26, major_segments=96, minor_segments=32, location=(0, 0, 3.35))
    rim = bpy.context.active_object
    rim.rotation_euler = (math.radians(90), 0, 0)
    rim.data.materials.append(walnut)

    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=2.95, depth=0.22, location=(0, 0, 3.35))
    disc = bpy.context.active_object
    disc.rotation_euler = (math.radians(90), 0, 0)
    disc.data.materials.append(red_enamel)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.68, depth=0.36, location=(0, -0.14, 3.35))
    hub = bpy.context.active_object
    hub.rotation_euler = (math.radians(90), 0, 0)
    hub.data.materials.append(brass)

    for i in range(24):
        ang = (i / 24.0) * math.pi * 2.0
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.09, location=(math.cos(ang)*3.15, -0.24, 3.35 + math.sin(ang)*3.15))
        bpy.context.active_object.data.materials.append(bulb_warm)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.25))
    base = bpy.context.active_object
    base.scale = (4.8, 0.85, 0.5)
    base.data.materials.append(walnut)

    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=24.0, fill_type="NGON", location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(snow_mat)

    for side in (-1, 1):
        for tier in range(3):
            bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=1.6 - tier * 0.35, depth=2.0, location=(side * 5.8, 3.2, 1.4 + tier * 1.15))
            bpy.context.active_object.data.materials.append(green_enamel)

    bpy.ops.export_scene.gltf(filepath="/output/roleta_natalina.glb", export_format="GLB")

if __name__ == "__main__":
    build_roleta_blender()`;

export function SettingsModal({
  open,
  slices,
  activeCamera,
  exportingGlb,
  onClose,
  onUpdateSlices,
  onRestoreDefaults,
  onSelectCamera,
  onExportPng,
  onExportGlb,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('items');
  const [newLabel, setNewLabel] = useState('');
  const [copied, setCopied] = useState(false);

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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ROLETA_BPY_SCRIPT);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#12161e] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 id="settings-title" className="font-display text-lg font-semibold text-white">
            Configurações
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

        {/* Settings Tabs */}
        <div className="flex items-center gap-1.5 border-b border-white/10 bg-[#0d1016] px-6 py-2.5">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'items'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            Itens da Roleta ({slices.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('camera')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'camera'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            Câmera & Foto
          </button>
          <button
            type="button"
            onClick={() => setTab('blender')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'blender'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            Blender & .GLB
          </button>
        </div>

        {/* Tab 1: Itens da Roleta */}
        {tab === 'items' && (
          <>
            <form
              onSubmit={handleAdd}
              className="flex items-center gap-2 border-b border-white/10 px-6 py-3.5"
            >
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Ex: Cantar música natalina..."
                maxLength={60}
                className="flex-1 rounded-lg border border-white/10 bg-[#0a0c10] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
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
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0d1016] px-3.5 py-2.5"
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

            <div className="flex items-center justify-between border-t border-white/10 bg-[#0d1016] px-6 py-3.5">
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
          </>
        )}

        {/* Tab 2: Câmera & Foto */}
        {tab === 'camera' && (
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div>
              <h3 className="text-xs font-medium text-slate-400">Ângulos predefinidos</h3>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                {CAMERA_OPTIONS.map((cam) => {
                  const active = activeCamera === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => {
                        onSelectCamera(cam.id);
                        onClose();
                      }}
                      className={`rounded-lg border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-amber-400/60 bg-amber-500/10 text-white'
                          : 'border-white/10 bg-[#0d1016] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <div className="text-sm font-semibold">{cam.label}</div>
                      <div className="mt-1 text-xs text-slate-400">{cam.desc}</div>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs text-slate-400">
                Você também pode arrastar livremente na cena para girar 360° e explorar toda a vila natalina.
              </p>
            </div>

            <div className="border-t border-white/10 pt-4">
              <h3 className="text-xs font-medium text-slate-400">Captura de imagem</h3>
              <button
                type="button"
                onClick={onExportPng}
                className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10"
              >
                <Camera className="h-4 w-4 text-amber-400" />
                Salvar captura PNG da cena atual
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Blender & .GLB */}
        {tab === 'blender' && (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-300">
                  /docker/generate_roleta_bpy.py
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar script bpy
                    </>
                  )}
                </button>
              </div>

              <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#0a0c10] p-4 font-mono text-xs leading-relaxed text-slate-200">
                <code>{ROLETA_BPY_SCRIPT}</code>
              </pre>

              <div className="mt-4 rounded-lg border border-white/10 bg-[#0d1016] p-3.5">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                  <Terminal className="h-4 w-4 text-amber-400" />
                  Executar no Blender local
                </div>
                <pre className="mt-1.5 overflow-x-auto font-mono text-xs text-amber-300">
                  <code>blender --background --python docker/generate_roleta_bpy.py</code>
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-white/10 bg-[#0d1016] px-6 py-3.5">
              <span className="text-xs text-slate-400">
                Exporta a roleta, duendes, renas, pinheiros e vila em .glb.
              </span>
              <button
                type="button"
                onClick={onExportGlb}
                disabled={exportingGlb}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {exportingGlb ? (
                  <>
                    <Box className="h-3.5 w-3.5" />
                    Exportando…
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    Baixar Roleta (.glb)
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
