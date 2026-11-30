import { ArrowDown, ArrowUp, CheckCircle2, FilePlus2, Search, Trash2, X } from 'lucide-react';
import type { AudioTrack } from '../types/audio';
import { formatDuration } from '../utils/audioStudio';

export type QueueFilter = 'all' | 'pending' | 'approved';

interface QueueSidebarProps {
  tracks: AudioTrack[];
  selectedId: string | null;
  searchQuery: string;
  filter: QueueFilter;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectTrack: (id: string) => void;
  onSearchChange: (value: string) => void;
  onFilterChange: (filter: QueueFilter) => void;
  onMoveTrack: (id: string, direction: -1 | 1) => void;
  onDeleteTrack: (id: string) => void;
  onOpenImportModal: () => void;
}

export function QueueSidebar({
  tracks,
  selectedId,
  searchQuery,
  filter,
  mobileOpen,
  onCloseMobile,
  onSelectTrack,
  onSearchChange,
  onFilterChange,
  onMoveTrack,
  onDeleteTrack,
  onOpenImportModal,
}: QueueSidebarProps) {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTracks = tracks.filter((track) => {
    if (filter === 'approved' && track.status !== 'approved') return false;
    if (filter === 'pending' && track.status === 'approved') return false;
    if (!normalizedQuery) return true;
    return (
      track.title.toLowerCase().includes(normalizedQuery) ||
      track.text.toLowerCase().includes(normalizedQuery)
    );
  });

  const approvedCount = tracks.filter((t) => t.status === 'approved').length;

  const content = (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-zinc-200 px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              Cola de producción
            </h2>
            <p className="mt-0.5 font-mono text-xs text-zinc-500 tabular-nums">
              {approvedCount} de {tracks.length} aprobados
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Cerrar cola de producción"
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative mt-3">
          <label htmlFor="queue-search" className="sr-only">
            Buscar guiones
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            id="queue-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar texto o título…"
            className="w-full rounded-lg border border-zinc-200 bg-[#F7F7F5] py-2 pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:bg-white focus:outline-none"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filtrar audios por estado"
          className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1"
        >
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'pending', label: 'Pendientes' },
              { id: 'approved', label: 'Aprobados' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(tab.id)}
                className={`min-h-[30px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2" data-testid="queue-list">
        {filteredTracks.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs font-medium text-zinc-600">
              {tracks.length === 0
                ? 'Todavía no hay audios en tu serie.'
                : 'Ningún audio coincide con el filtro.'}
            </p>
            <button
              type="button"
              onClick={onOpenImportModal}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Importar lista de textos
            </button>
          </div>
        ) : (
          <ul className="space-y-1">
            {filteredTracks.map((track) => {
              const globalIndex = tracks.findIndex((t) => t.id === track.id);
              const isSelected = track.id === selectedId;
              const statusLabel =
                track.status === 'approved'
                  ? 'Aprobado'
                  : track.hasAudio
                    ? 'Generado'
                    : 'Borrador';

              return (
                <li key={track.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTrack(track.id);
                      onCloseMobile();
                    }}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-zinc-950 text-white'
                        : 'text-zinc-800 hover:bg-zinc-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-xs tabular-nums ${
                              isSelected ? 'text-orange-300' : 'text-zinc-400'
                            }`}
                          >
                            {String(globalIndex + 1).padStart(2, '0')}
                          </span>
                          <span className="truncate text-sm font-medium">
                            {track.title || `Audio ${globalIndex + 1}`}
                          </span>
                        </div>
                        <div
                          className={`mt-1 flex items-center gap-1.5 text-xs ${
                            isSelected ? 'text-zinc-300' : 'text-zinc-500'
                          }`}
                        >
                          {track.status === 'approved' && (
                            <CheckCircle2
                              className={`h-3.5 w-3.5 shrink-0 ${
                                isSelected ? 'text-emerald-400' : 'text-emerald-600'
                              }`}
                            />
                          )}
                          <span>{statusLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{track.mode === 'dual' ? 'Diálogo' : track.primarySpeaker.voice}</span>
                          {track.audioMeta?.durationSeconds ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatDuration(track.audioMeta.durationSeconds)}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </button>

                  <div
                    className={`mt-1 flex items-center justify-end gap-1 px-2 pb-1 ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                    } transition-opacity`}
                  >
                    <button
                      type="button"
                      disabled={globalIndex <= 0}
                      onClick={() => onMoveTrack(track.id, -1)}
                      aria-label={`Subir '${track.title}'`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={globalIndex >= tracks.length - 1}
                      onClick={() => onMoveTrack(track.id, 1)}
                      aria-label={`Bajar '${track.title}'`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTrack(track.id)}
                      aria-label={`Eliminar '${track.title}'`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-zinc-200 p-3">
        <button
          type="button"
          onClick={onOpenImportModal}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-[#F7F7F5] px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 transition-colors whitespace-nowrap cursor-pointer"
        >
          <FilePlus2 className="h-4 w-4 text-zinc-600" />
          Importar serie de textos
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Cola de audios"
        className="hidden lg:block w-[296px] shrink-0 border-r border-zinc-200 bg-white"
      >
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[300px] max-w-[85vw] border-r border-zinc-200 bg-white shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
