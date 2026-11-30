import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { parseBatchScriptText } from '../utils/audioStudio';

interface BatchImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (rawText: string, splitMode: 'auto' | 'paragraphs' | 'lines', replaceExisting: boolean) => void;
}

export function BatchImportModal({ open, onClose, onImport }: BatchImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [splitMode, setSplitMode] = useState<'auto' | 'paragraphs' | 'lines'>('auto');
  const [replaceExisting, setReplaceExisting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const previewItems = parseBatchScriptText(rawText, splitMode);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (previewItems.length === 0) return;
    onImport(rawText, splitMode, replaceExisting);
    setRawText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="import-modal-title" className="font-display text-base font-semibold text-zinc-950">
              Importar serie de textos
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Pega todos tus guiones de golpe y los dividiremos para trabajarlos uno por uno.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar importación"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg bg-zinc-100 p-1" role="group" aria-label="Regla de división">
              {(
                [
                  { id: 'auto', label: 'Automático' },
                  { id: 'paragraphs', label: 'Por párrafos' },
                  { id: 'lines', label: 'Por línea' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSplitMode(opt.id)}
                  className={`min-h-[30px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    splitMode === opt.id
                      ? 'bg-white text-zinc-950 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <span className="font-mono text-xs text-zinc-600 tabular-nums">
              {previewItems.length}{' '}
              {previewItems.length === 1 ? 'audio detectado' : 'audios detectados'}
            </span>
          </div>

          <div>
            <label htmlFor="batch-import-textarea" className="sr-only">
              Pega la serie de textos
            </label>
            <textarea
              id="batch-import-textarea"
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Ejemplo:\n1. Bienvenidos al primer módulo del curso.\n2. En el siguiente bloque veremos cómo aplicar la técnica paso a paso.\n3. Gracias por escuchar, nos vemos en el próximo episodio.`}
              className="w-full resize-y rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3.5 py-3 text-sm leading-relaxed text-zinc-950 placeholder:text-zinc-400 focus:border-[#EA580C] focus:bg-white focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 accent-[#EA580C]"
            />
            Reemplazar la cola actual (si no se marca, se añadirán al final)
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={previewItems.length === 0}
              className="min-h-[40px] rounded-lg bg-[#EA580C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50 cursor-pointer disabled:cursor-default"
            >
              Añadir {previewItems.length || ''} a la cola
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
