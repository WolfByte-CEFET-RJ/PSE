import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs, doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { useAuth } from "../../../app/auth/AuthContext";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Input } from "../../../components/ui/Input/Input";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { navigationItems } from "../../../app/config/navigation";
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { matchesTeamScope } from "../../../app/services/cargosService";
import { TeamContextSelector } from "../../../components/composed/TeamContextSelector/TeamContextSelector";

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-text-secondary" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" strokeLinecap="round" />
    </svg>
  );
}

const ETAPAS_LABELS = {
  inscricao: 'Inscrição',
  dinamica: 'Dinâmica',
  entrevista: 'Entrevista',
  case: 'Case',
};
const ETAPAS_ORDER = ['inscricao', 'dinamica', 'entrevista', 'case'];

export function ApplicantsListPage() {
  const navigate = useNavigate();
  const { activePse, activeTeamScope } = useAuth();
  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTeam, setSelectedTeam] = useState("Todos");
  const [selectedStatus, setSelectedStatus] = useState("Todos");

  // Buscar inscrições reais da edição e enriquecer com dados do perfil
  useEffect(() => {
    const fetchApplicants = async () => {
      if (!activePse) {
        setLoading(false);
        return;
      }
      // DIDÁTICO: Busca todos os candidatos inscritos nesta edição para manter o histórico da Etapa 1
      const q = query(
        collection(db, 'applications'),
        where('edition', '==', activePse.edition)
      );
      const appsSnap = await getDocs(q);

      const enriched = (await Promise.all(
        appsSnap.docs.map(async (appDoc) => {
          const app = appDoc.data();
          let perfil = {};
          try {
            const userSnap = await getDoc(doc(db, 'users', app.userId));
            if (userSnap.exists()) {
              perfil = userSnap.data();
              // Ignora o admin na lista de avaliação
              if (perfil.cargo === 'admin') return null;
            }
          } catch (e) {
            // console.warn('[ApplicantsList] Erro ao buscar perfil:', e);
          }

          const nome = perfil.nome ?? 'Sem nome';
          const initials = nome.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

          const appStageIdx = ETAPAS_ORDER.indexOf(app.etapaAtual ?? 'inscricao');
          const hasAdvanced = appStageIdx > 0;
          const stageStatus = app.historicoEtapas?.inscricao?.status
            ?? (hasAdvanced ? 'aprovado' : (app.status ?? 'pendente'));

          return {
            id: appDoc.id,
            userId: app.userId,
            name: nome,
            email: perfil.email ?? app.email ?? '---',
            matricula: perfil.matricula ?? '---',
            team: app.equipeDesejada ?? '---',
            status: stageStatus,
            hasAdvanced,
            etapaAtual: app.etapaAtual ?? 'inscricao',
            initials,
            date: app.criadoEm?.toDate
              ? app.criadoEm.toDate().toLocaleDateString('pt-BR')
              : '---',
          };
        })
      )).filter(Boolean); // Remove os nulls da lista

      setApplicants(enriched);
      setLoading(false);
    };
    fetchApplicants();
  }, [activePse]);

  // DIDÁTICO [ETAPA 04]: Gestor enxerga apenas os inscritos da sua equipe; Admin alterna Global/equipes
  const scopedApplicants = applicants.filter((a) =>
    matchesTeamScope(a.team, activeTeamScope)
  );

  // Extrair subequipes únicas dentro do escopo ativo
  const teamFilterOptions = ["Todos", ...new Set(scopedApplicants.map(a => a.team).filter(Boolean))];
  const effectiveSelectedTeam = teamFilterOptions.includes(selectedTeam) ? selectedTeam : "Todos";

  // Altera o status de um candidato no Firestore e no state local
  const handleStatusChange = async (appId, newStatus) => {
    try {
      const applicant = applicants.find(a => a.id === appId);
      const updates = {
        status: newStatus,
        'historicoEtapas.inscricao': {
          status: newStatus,
          atualizadoEm: new Date(),
        }
      };
      await updateDoc(doc(db, 'applications', appId), updates);

      // DIDÁTICO: A decisão fica salva na inscrição (applications) e só é oficializada no usuário na virada da etapa
      setApplicants((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, status: newStatus } : a))
      );
    } catch (err) {
      console.error('[ApplicantsList] Erro ao atualizar status:', err);
    }
  };

  const statusBadgeMap = {
    aprovado: { label: "Aprovado ✅", variant: "success" },
    reprovado: { label: "Reprovado ❌", variant: "danger" },
    desistiu: { label: "Desistiu ⚪", variant: "neutral" },
    pendente: { label: "Pendente ⏳", variant: "warning" },
  };

  // Filtra candidatos por busca de texto, subequipe selecionada e status dentro do escopo ativo
  const filteredApplicants = scopedApplicants.filter((applicant) => {
    const matchesSearch =
      applicant.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      applicant.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      applicant.matricula.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesTeam =
      effectiveSelectedTeam === "Todos" || applicant.team === effectiveSelectedTeam;

    const matchesStatus =
      selectedStatus === "Todos" || applicant.status === selectedStatus.toLowerCase();

    return matchesSearch && matchesTeam && matchesStatus;
  });

  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando inscritos...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">

        {/* Cabeçalho com botão de Voltar */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Home"
            variant="secondary"
            onClick={() => navigate(-1)}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Inscritos no PSE" initials="RF" />
          </div>
        </div>

        {/* Banner de Métrica Limpo do Total de Inscritos */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">PSE 20{activePse?.edition} • Etapa 1</span>
            <h2 className="text-2xl font-bold text-text-primary mt-1">Total de Candidatos Inscritos</h2>
            <p className="text-xs text-text-secondary mt-0.5">Candidatos com formulário enviado e aguardando dinâmica.</p>
          </div>
          <div className="rounded-2xl bg-white px-5 py-3 shadow-sm border border-primary/20 text-center min-w-[120px]">
            <span className="text-xs font-bold uppercase tracking-widest text-text-secondary">Inscritos</span>
            <p className="text-3xl font-headline font-bold text-primary">{scopedApplicants.length}</p>
          </div>
        </Card>

        {/* Seletor / Indicador de Escopo por Equipe (Etapa 04) */}
        <TeamContextSelector title="Escopo de Inscritos" />

        {/* Filtros e Busca */}
        <Card className="flex flex-col gap-4 py-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">

            {/* Campo de Busca por Texto */}
            <div className="relative flex-1">
              <Input
                placeholder="Buscar por nome, e-mail ou matrícula..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                <SearchIcon />
              </div>
            </div>

          </div>

          {/* Filtro por Status da Inscrição */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-xs font-bold text-text-secondary shrink-0">Status:</span>
            {["Todos", "Pendente", "Aprovado", "Reprovado", "Desistiu"].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setSelectedStatus(status)}
                className={`
                  shrink-0 rounded-full px-3 py-1 text-xs font-bold transition-all duration-200
                  ${selectedStatus === status
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                {status}
              </button>
            ))}
          </div>

          {/* Filtro por Subequipes */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none">
            {teamFilterOptions.map((team) => (
              <button
                key={team}
                type="button"
                onClick={() => setSelectedTeam(team)}
                className={`
                  shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-200
                  ${effectiveSelectedTeam === team
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                {team === "Todos" ? "Todos" : getPseTeamOptionLabel(team)}
              </button>
            ))}
          </div>
        </Card>

        {/* Lista de Cards de Candidatos */}
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredApplicants.length > 0 ? (
            filteredApplicants.map((applicant) => (
              <Card
                key={applicant.id}
                className={`
                  flex flex-col justify-between gap-4 p-5 transition-all duration-200
                  ${applicant.status === 'aprovado' ? 'hover:border-success/50' : ''}
                  ${applicant.status === 'reprovado' ? 'opacity-75 hover:border-error/40' : ''}
                  ${applicant.status === 'desistiu' ? 'opacity-60 bg-surface-muted/50' : ''}
                  ${applicant.status === 'pendente' ? 'hover:border-primary/40' : ''}
                `}
              >
                <div className="flex items-start gap-3.5">
                  <Avatar initials={applicant.initials} size="md" />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-text-primary text-base truncate">
                        {applicant.name}
                      </h3>
                      {/* Badge de status dinâmico baseado no estado real do candidato */}
                      {statusBadgeMap[applicant.status] ? (
                        <Badge variant={statusBadgeMap[applicant.status].variant}>
                          {statusBadgeMap[applicant.status].label}
                        </Badge>
                      ) : null}
                    </div>

                    <p className="text-xs text-text-secondary mt-0.5 truncate">
                      {applicant.email} • Matrícula: {applicant.matricula}
                    </p>

                    <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                      <span className="inline-block rounded-lg bg-primary-light/50 px-2.5 py-1 text-xs font-bold text-primary">
                        {getPseTeamOptionLabel(applicant.team)}
                      </span>
                      <span className="inline-block rounded-lg bg-surface-muted px-2.5 py-1 text-xs font-bold text-text-secondary">
                        Fase: {ETAPAS_LABELS[applicant.etapaAtual] ?? applicant.etapaAtual}
                      </span>
                      {applicant.hasAdvanced && (
                        <span className="inline-block rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                          {ETAPAS_LABELS[applicant.etapaAtual] ?? applicant.etapaAtual} ➔
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-text-secondary">
                  <span>Inscrito em: {applicant.date}</span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {applicant.status !== "aprovado" && (
                      <Button
                        variant="ghost"
                        className="text-xs py-1 px-2 min-h-0 text-success font-bold"
                        onClick={() => handleStatusChange(applicant.id, "aprovado")}
                      >
                        Aprovar ✅
                      </Button>
                    )}
                    {applicant.status !== "reprovado" && (
                      <Button
                        variant="ghost"
                        className="text-xs py-1 px-2 min-h-0 text-error font-bold"
                        onClick={() => handleStatusChange(applicant.id, "reprovado")}
                      >
                        Reprovar ❌
                      </Button>
                    )}
                    {applicant.status !== "desistiu" && (
                      <Button
                        variant="ghost"
                        className="text-xs py-1 px-2 min-h-0 text-text-secondary font-bold"
                        onClick={() => handleStatusChange(applicant.id, "desistiu")}
                      >
                        Desistiu ⚪
                      </Button>
                    )}
                    {applicant.status !== "pendente" && (
                      <Button
                        variant="ghost"
                        className="text-xs py-1 px-2 min-h-0 text-text-muted font-bold"
                        onClick={() => handleStatusChange(applicant.id, "pendente")}
                      >
                        ↺ Desfazer
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))
          ) : (
            <Card className="col-span-full py-10 text-center text-text-secondary">
              <p className="text-base font-semibold">Nenhum candidato encontrado com esse filtro.</p>
              <p className="text-xs mt-1">Tente buscar por outro nome ou selecionar outra equipe.</p>
            </Card>
          )}
        </div>

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
