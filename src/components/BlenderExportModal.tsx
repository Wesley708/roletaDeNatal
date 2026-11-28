import { useState } from 'react';
import { Check, Copy, Download, Terminal, X } from 'lucide-react';

interface BlenderExportModalProps {
  open: boolean;
  onClose: () => void;
  onDownloadGlb: () => void;
}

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
    walnut = make_mat("Nogueira", (0.11, 0.06, 0.04, 1.0), roughness=0.45)
    brass = make_mat("LataoPolido", (0.85, 0.66, 0.22, 1.0), roughness=0.18, metallic=0.95)
    red_enamel = make_mat("EsmalteVermelho", (0.85, 0.12, 0.15, 1.0), roughness=0.25)
    green_enamel = make_mat("EsmalteVerde", (0.04, 0.54, 0.26, 1.0), roughness=0.25)
    snow_mat = make_mat("NeveFresca", (0.92, 0.95, 0.98, 1.0), roughness=0.85)
    bulb_warm = make_mat("Lampada", (1.0, 0.85, 0.45, 1.0), 0.15, 0.0, (1.0, 0.78, 0.35, 1.0), 6.0)

    bpy.ops.mesh.primitive_torus_add(major_radius=3.15, minor_radius=0.26, major_segments=64, minor_segments=24, location=(0, 0, 3.35))
    rim = bpy.context.active_object
    rim.rotation_euler = (math.radians(90), 0, 0)
    rim.data.materials.append(walnut)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.95, depth=0.22, location=(0, 0, 3.35))
    disc = bpy.context.active_object
    disc.rotation_euler = (math.radians(90), 0, 0)
    disc.data.materials.append(red_enamel)

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.68, depth=0.36, location=(0, -0.14, 3.35))
    hub = bpy.context.active_object
    hub.rotation_euler = (math.radians(90), 0, 0)
    hub.data.materials.append(brass)

    for i in range(24):
        ang = (i / 24.0) * math.pi * 2.0
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.09, location=(math.cos(ang)*3.15, -0.24, 3.35 + math.sin(ang)*3.15))
        bpy.context.active_object.data.materials.append(bulb_warm)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.25))
    base = bpy.context.active_object
    base.scale = (4.8, 0.85, 0.5)
    base.data.materials.append(walnut)

    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=18.0, fill_type="NGON", location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(snow_mat)

    for side in (-1, 1):
        for tier in range(3):
            bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=1.6 - tier * 0.35, depth=2.0, location=(side * 5.8, 3.2, 1.4 + tier * 1.15))
            bpy.context.active_object.data.materials.append(green_enamel)

    bpy.ops.export_scene.gltf(filepath="/output/roleta_natalina.glb", export_format="GLB")

if __name__ == "__main__":
    build_roleta_blender()`;

export function BlenderExportModal({ open, onClose, onDownloadGlb }: BlenderExportModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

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
      aria-labelledby="blender-export-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#14171f] text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div>
            <h2 id="blender-export-title" className="font-display text-lg font-semibold text-white">
              Exportar Cena 3D & Script Blender (.bpy)
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Este sandbox web não possui o binário do Blender nem daemon Docker instalado. A cena inteira da <span className="text-slate-200 font-medium">Roleta Natalina</span> foi reconstruída com iluminação PBR de estúdio em WebGL e pode ser baixada diretamente em <span className="font-mono text-amber-400">.glb</span> para abrir no Blender, ou gerada via script <span className="font-mono text-slate-200">bpy</span> abaixo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-mono text-xs text-slate-300">/docker/generate_roleta_bpy.py</span>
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
                  Copiar Python (bpy)
                </>
              )}
            </button>
          </div>

          <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#0b0d12] p-4 font-mono text-xs leading-relaxed text-slate-200">
            <code>{ROLETA_BPY_SCRIPT}</code>
          </pre>

          <div className="mt-4 rounded-lg border border-white/10 bg-[#10131a] p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <Terminal className="h-4 w-4 text-amber-400" />
              Executar no Blender local (headless ou via MCP)
            </div>
            <pre className="mt-1.5 overflow-x-auto font-mono text-xs text-amber-300">
              <code>blender --background --python docker/generate_roleta_bpy.py</code>
            </pre>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-white/10 bg-[#10131a] px-6 py-3.5">
          <span className="text-xs text-slate-400">
            O arquivo .glb inclui a roleta, duendes, renas, pinheiros e presentes.
          </span>
          <button
            type="button"
            onClick={onDownloadGlb}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Baixar Roleta (.glb)
          </button>
        </div>
      </div>
    </div>
  );
}
