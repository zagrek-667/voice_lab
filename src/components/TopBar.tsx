interface TopBarProps {
  onOpenQueueMobile: () => void;
  onOpenImportModal: () => void;
  onFocusPresets: () => void;
  onOpenExportModal: () => void;
  onCreateNewTrack: () => void;
}

export function TopBar({
  onOpenQueueMobile,
  onOpenImportModal,
  onFocusPresets,
  onOpenExportModal,
  onCreateNewTrack,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        <a
          href="#editor-principal"
          className="font-display text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
        >
          VozStudio
        </a>

        <nav
          aria-label="Navegación del estudio"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600"
        >
          <button
            type="button"
            onClick={onOpenQueueMobile}
            className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Guiones
          </button>
          <button
            type="button"
            onClick={onOpenImportModal}
            className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Importar serie
          </button>
          <button
            type="button"
            onClick={onFocusPresets}
            className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Estilos vocales
          </button>
          <button
            type="button"
            onClick={onOpenExportModal}
            className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Exportar serie
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onCreateNewTrack}
            className="min-h-[38px] rounded-lg bg-[#111315] px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Nuevo audio
          </button>
        </div>
      </div>
    </header>
  );
}
