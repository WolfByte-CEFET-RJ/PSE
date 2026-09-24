// ============================================================
// DashboardHeader.jsx
// Top Header Global do Portal IEEE (Limpo e Perfeitamente Alinhado)
//
// Como funciona para iniciantes:
//   - Alinhado perfeitamente no fluxo normal da página (sem margens negativas).
//   - Linha divisória suave abaixo (border-b border-border/60).
//   - Exibe a marca "Portal IEEE", a pílula de status e o botão de recarregar.
// ============================================================
import logo from '../../../assets/logo.svg'

export function DashboardHeader() {
  function handleRefresh() {
    window.location.reload();
  }

  return (
    <header className="mb-3 flex w-full items-center justify-between gap-4 border-b border-border/60 pb-3">
      {/* LADO ESQUERDO: Marca Portal IEEE + Pílula de Status da Sala */}
      <div className="flex flex-col items-start">
        <div className="flex items-center gap-2">
          <img src={logo} alt="Logo Dream" className="h-8 drop-shadow-sm" />
          <h1 className="font-headline text-[26px] font-extrabold tracking-tight text-primary">
            Portal IEEE
          </h1>
        </div>

        {/* Pílula de Status (Mini-sistema de Sala) */}
        <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/80 bg-emerald-50/90 px-3 py-1 text-[11px] font-bold tracking-wide text-emerald-700 shadow-2xs">
          <svg
            className="h-3.5 w-3.5 stroke-emerald-600"
            viewBox="0 0 24 24"
            fill="none"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 20V6a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14" />
            <path d="M2 20h20" />
            <path d="M14 12v.01" />
          </svg>
          <span>ABERTA POR GESTÃO</span>
        </div>
      </div>

      {/* LADO DIREITO: Botão 1 (🔄 Recarregar) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleRefresh}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100/90 text-slate-600 shadow-2xs transition-all duration-200 hover:bg-slate-200 active:scale-95 cursor-pointer"
          title="Recarregar / Sincronizar"
          aria-label="Recarregar / Sincronizar"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
            <path d="M16 16h5v5" />
          </svg>
        </button>
      </div>
    </header>
  );
}
