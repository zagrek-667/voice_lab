import { useEffect, useState } from 'react';
import { CheckCircle2, Layers, Loader2, X } from 'lucide-react';
import type { AudioTrack } from '../types/audio';
import { formatDuration, type AudioExportFormat } from '../utils/audioStudio';

interface ExportSeriesModalProps {
  open: boolean;
  tracks: AudioTrack[];
  onClose: () => void;
  onDownloadTrack: (trackId: string, format: AudioExportFormat) => Promise<void> | void;
  onExportCombined: (
    includeOnlyApproved: boolean,
    pauseSeconds: number,
    format: AudioExportFormat,
  ) => Promise<void>;
}

export function ExportSeriesModal({
  open,
  tracks,
  onClose,
  onDownloadTrack,
  onExportCombined,
}: ExportSeriesModalProps) {
  const [includeOnlyApproved, setIncludeOnlyApproved] = useState(false);
  const [pauseSeconds, setPauseSeconds] = useState(0.4);
  const [combinedFormat, setCombinedFormat] = useState<AudioExportFormat>('mp3');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const generatedTracks = tracks.filter((t) => t.hasAudio);
  const targetTracks = includeOnlyApproved
    ? generatedTracks.filter((t) => t.status === 'approved')
    : generatedTracks;

  const totalDuration =
    targetTracks.reduce(
      (sum, t) => sum + (t.audioMeta?.durationSeconds ?? 0),
      0,
    ) +
    Math.max(0, targetTracks.length - 1) * pauseSeconds;

  const handleCombine = async () => {
    if (targetTracks.length === 0) return;
    setIsExporting(true);
    try {
      await onExportCombined(includeOnlyApproved, pauseSeconds, combinedFormat);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="export-modal-title" className="font-display text-base font-semibold text-zinc-950">
              Exportar serie de audios
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Descarga cada pista en WAV o MP3, o únelas en un archivo maestro continuo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar exportación"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-[#FAF9F7] px-4 py-3">
            <label className="flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeOnlyApproved}
                onChange={(e) => setIncludeOnlyApproved(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 accent-[#EA580C]"
              />
              Incluir solo audios aprobados
            </label>

            <div className="flex items-center gap-2">
              <label htmlFor="pause-select" className="text-xs text-zinc-600">
                Pausa entre clips
              </label>
              <select
                id="pause-select"
                value={pauseSeconds}
                onChange={(e) => setPauseSeconds(Number(e.target.value))}
                className="rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs text-zinc-900"
              >
                <option value={0.2}>0.2 s</option>
                <option value={0.4}>0.4 s</option>
                <option value={0.8}>0.8 s</option>
                <option value={1.2}>1.2 s</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-700">
              Formato para serie combinada
            </span>
            <div
              role="group"
              aria-label="Formato de exportación combinada"
              className="inline-flex rounded-lg bg-zinc-100 p-1"
            >
              {(
                [
                  { id: 'mp3', label: 'MP3 (192 kbps)' },
                  { id: 'wav', label: 'WAV (sin pérdida)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCombinedFormat(opt.id)}
                  className={`min-h-[30px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    combinedFormat === opt.id
                      ? 'bg-white text-zinc-950 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {targetTracks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-300 px-4 py-8 text-center text-xs text-zinc-500">
              {generatedTracks.length === 0
                ? 'Genera al menos un audio en el estudio para poder exportarlo aquí.'
                : 'No hay pistas aprobadas todavía. Desmarca el filtro para exportar todas las generadas.'}
            </div>
          ) : (
            <ul className="max-h-64 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200">
              {targetTracks.map((track) => {
                const idx = tracks.findIndex((t) => t.id === track.id);
                return (
                  <li
                    key={track.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-zinc-400 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate font-medium text-zinc-900">
                          {track.title}
                        </span>
                        {track.status === 'approved' && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs text-zinc-500 tabular-nums">
                        {formatDuration(track.audioMeta?.durationSeconds ?? 0, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDownloadTrack(track.id, 'wav')}
                        aria-label={`Descargar '${track.title}' en WAV`}
                        className="inline-flex h-8 items-center justify-center rounded-md border border-zinc-200 px-2.5 font-mono text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap cursor-pointer"
                      >
                        WAV
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDownloadTrack(track.id, 'mp3')}
                        aria-label={`Descargar '${track.title}' en MP3`}
                        className="inline-flex h-8 items-center justify-center rounded-md border border-zinc-200 px-2.5 font-mono text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap cursor-pointer"
                      >
                        MP3
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4">
            <span className="font-mono text-xs text-zinc-600 tabular-nums">
              {targetTracks.length} pistas · Duración combinada {formatDuration(totalDuration, true)}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={targetTracks.length === 0 || isExporting}
                onClick={handleCombine}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#EA580C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50 whitespace-nowrap cursor-pointer disabled:cursor-default"
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
                {isExporting
                  ? `Exportando ${combinedFormat.toUpperCase()}…`
                  : `Descargar serie combinada (.${combinedFormat})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
