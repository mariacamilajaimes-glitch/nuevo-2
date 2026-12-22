import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, RefreshCw, Replace } from 'lucide-react';

interface CodeConflictModalProps {
  isOpen: boolean;
  code: string;
  existingName?: string;
  existingBrand?: string;
  busy?: boolean;
  onReplace: () => void;
  onRetry: () => void;
}

/**
 * Aviso cuando el administrador intenta usar un código de perfume que ya
 * existe (por ejemplo D-108). Permite reemplazar la ficha existente o volver
 * al formulario para escribir otro código.
 */
export const CodeConflictModal: React.FC<CodeConflictModalProps> = ({
  isOpen,
  code,
  existingName,
  existingBrand,
  busy = false,
  onReplace,
  onRetry
}) => {
  if (!isOpen) return null;

  const detail = existingName
    ? `${existingName}${existingBrand ? ` · ${existingBrand}` : ''}`
    : 'otro perfume del catálogo';

  return createPortal(
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="code-conflict-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onRetry();
      }}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-[#111111] border border-[#C9A84C]/50 shadow-2xl p-5 sm:p-6 space-y-4"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <h3
              id="code-conflict-title"
              className="text-base sm:text-lg font-bold font-serif-luxury text-stone-100"
            >
              Código repetido: {code}
            </h3>
            <p className="text-xs text-stone-300 leading-relaxed">
              El código <span className="font-mono font-bold text-[#F0D080]">{code}</span> ya está
              asignado a <span className="font-semibold text-stone-100">{detail}</span>. Cada
              perfume debe tener un código único y no puede aparecer dos veces.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#161616] border border-stone-800 p-3 text-[11px] text-stone-400 leading-relaxed">
          <strong className="text-[#F0D080]">Reemplazar:</strong> sobrescribe la ficha existente
          con los datos actuales.{' '}
          <strong className="text-[#F0D080]">Reintentar:</strong> vuelve al formulario para
          escribir otro código.
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onReplace}
            className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 font-bold text-xs uppercase tracking-wider hover:brightness-110 transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Replace className="w-4 h-4" />
            <span>{busy ? 'Reemplazando...' : 'Reemplazar existente'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onRetry}
            className="flex-1 py-3 px-4 rounded-xl border border-stone-700 text-stone-200 hover:border-[#C9A84C]/60 hover:text-white font-semibold text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Reintentar</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
