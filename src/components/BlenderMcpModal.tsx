import { useState } from 'react';
import { Check, Copy, Download, Terminal, X } from 'lucide-react';
import { BLENDER_MCP_STACK, StackFile } from '../data/blenderStack';

interface BlenderMcpModalProps {
  open: boolean;
  onClose: () => void;
  onDownloadGlb: () => void;
}

export function BlenderMcpModal({ open, onClose, onDownloadGlb }: BlenderMcpModalProps) {
  const [activeTabId, setActiveTabId] = useState<string>(BLENDER_MCP_STACK[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open) return null;

  const activeFile: StackFile =
    BLENDER_MCP_STACK.find((f) => f.id === activeTabId) ?? BLENDER_MCP_STACK[0];

  const handleCopy = async (file: StackFile) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedId(file.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in some iframe contexts; silently ignore
    }
  };

  const handleDownloadFile = (file: StackFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="blender-mcp-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#14171f] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div>
            <h2 id="blender-mcp-title" className="font-display text-lg font-semibold text-white">
              Stack Docker + Blender + MCP
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Este ambiente web executa em sandbox isolado sem daemon Docker nativo. O dado 3D na sua tela é gerado em tempo real via WebGL e pode ser baixado em <span className="font-mono text-amber-400">.glb</span>, junto aos arquivos reais para subir o Blender + <span className="font-mono text-slate-200">blender-mcp</span> localmente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* File Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-[#10131a] px-6 py-2.5">
          {BLENDER_MCP_STACK.map((file) => {
            const active = file.id === activeFile.id;
            return (
              <button
                key={file.id}
                type="button"
                onClick={() => setActiveTabId(file.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 font-mono text-xs transition-colors ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-medium'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {file.filename}
              </button>
            );
          })}
        </div>

        {/* Code Viewer */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">{activeFile.description}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(activeFile)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                {copiedId === activeFile.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadFile(activeFile)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar arquivo
              </button>
            </div>
          </div>

          <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#0b0d12] p-4 font-mono text-xs leading-relaxed text-slate-200">
            <code>{activeFile.content}</code>
          </pre>

          <div className="mt-4 rounded-lg border border-white/10 bg-[#10131a] p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <Terminal className="h-4 w-4 text-amber-400" />
              Comando para subir localmente com Docker
            </div>
            <pre className="mt-2 overflow-x-auto font-mono text-xs text-amber-300">
              <code>docker compose up --build</code>
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 border-t border-white/10 bg-[#10131a] px-6 py-3.5">
          <span className="text-xs text-slate-400">
            Arquivos também salvos na pasta <span className="font-mono text-slate-300">/docker</span> do projeto.
          </span>
          <button
            type="button"
            onClick={onDownloadGlb}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Baixar Dado 3D (.glb)
          </button>
        </div>
      </div>
    </div>
  );
}
