// ============================================================
// PseEditionDetailsPage.jsx
// Tela de Detalhes e Relatório de Edição Antiga (/admin/historico/:edicao)
//
// Como funciona a lógica para iniciantes:
//   1. Recebe a edição pela URL (ex: '2025.2') usando useParams().
//   2. Divide a navegação em 3 Abas:
//      - Aba 1: Funil & Estatísticas (visualização em funil do avanço dos candidatos)
//      - Aba 2: Trainees Aprovados (lista com filtro por equipe dos aprovados da época)
//      - Aba 3: Prontuário dos Participantes (auditoria com histórico completo de cada um)
//   3. O Modal de Prontuário permite ver as notas de Dinâmica, Entrevista e Case do trainee.
// ============================================================

import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { doc, getDoc, collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { useAuth } from "../../../app/auth/AuthContext";
import { ROLE_LABELS } from "../../../app/auth/roles";
import { buildEditionFilters, formatPseEdition } from "../../../app/services/pseService";
import { buildEditionSummaryFromEntries } from "../../../app/services/applicationService";
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Input } from "../../../components/ui/Input/Input";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Modal } from "../../../components/ui/Modal/Modal";
import { navigationItems } from "../../../app/config/navigation";

function formatTimestampDate(value) {
  if (!value) return "---";
  if (typeof value === "string") return value;
  const dateObj = typeof value.toDate === "function" ? value.toDate() : null;
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "---";
  return dateObj.toLocaleDateString("pt-BR");
}

function getInitials(name) {
  return (
    (name || "U")
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U"
  );
}

const STAGE_DISPLAY_LABELS = {
  inscricao: "1. Inscrição",
  dinamica: "2. Dinâmica em grupo",
  entrevista: "3. Entrevista",
  case: "4. Case",
};

function BackArrowIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PseEditionDetailsPage() {
  const { edicao } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState("funil");
  const [teamFilter, setTeamFilter] = useState("Todos");
  const [participantSearch, setParticipantSearch] = useState("");
  const [selectedParticipantForRecord, setSelectedParticipantForRecord] = useState(null);
  const [loading, setLoading] = useState(true);

  const userInitials = getInitials(user?.name);

  const [data, setData] = useState({
    nome: `PSE ${edicao}`,
    editionCode: "---",
    status: "closed",
    dataInicio: "---",
    dataFim: "---",
    totalInscritos: 0,
    totalAprovados: 0,
    taxaConversao: "0%",
    funnel: [],
    aprovados: [],
    participantes: [],
    source: "history",
  });

  // Carregar dados reais da edição (por doc ID em pse_editions, com fallback por campo 'edition')
  useEffect(() => {
    const fetchEditionDetails = async () => {
      try {
        let edData = null;
        const edSnap = await getDoc(doc(db, "pse_editions", edicao));
        if (edSnap.exists()) {
          edData = edSnap.data();
        } else {
          const filters = buildEditionFilters(edicao);
          if (filters.length > 0) {
            const byEditionSnap = await getDocs(
              query(collection(db, "pse_editions"), where("edition", "in", filters))
            );
            if (!byEditionSnap.empty) edData = byEditionSnap.docs[0].data();
          }
        }

        const safeEd = edData ?? {};
        const rawEdition = safeEd.edition ?? safeEd.edicao ?? edicao;
        const formattedEdition = formatPseEdition(rawEdition);
        const editionFilters = buildEditionFilters(rawEdition);
        const editionFiltersSet = new Set(editionFilters.map((v) => String(v).trim()));
        const isActive = safeEd.status === "active" || safeEd.status === "em_andamento";
        const nome =
          safeEd.nome ||
          safeEd.edicao ||
          (formattedEdition !== "---" ? `PSE IEEE CEFET ${formattedEdition}` : `PSE ${edicao}`);
        const dataInicio = safeEd.dataInicio ?? formatTimestampDate(safeEd.startedAt);
        const dataFim = isActive
          ? "Em andamento"
          : safeEd.dataFim ?? formatTimestampDate(safeEd.closedAt);

        // 1. Tenta carregar inscrições vivas em applications (existe enquanto o PSE está ativo)
        let participantes = [];
        let source = "history";
        let appsSnap = null;
        if (editionFilters.length > 0) {
          try {
            appsSnap = await getDocs(
              query(collection(db, "applications"), where("edition", "in", editionFilters))
            );
          } catch (_err) {
            appsSnap = null;
          }
        }

        if (appsSnap && !appsSnap.empty) {
          source = "applications";
          participantes = await Promise.all(
            appsSnap.docs.map(async (appDoc) => {
              const app = appDoc.data();
              let perfil = {};
              try {
                const userSnap = await getDoc(doc(db, "users", app.userId));
                if (userSnap.exists()) perfil = userSnap.data();
              } catch (_e) { /* ignore */ }

              const nomeUser = perfil.nome ?? "Sem nome";
              const teamLabel = getPseTeamOptionLabel(app.equipeDesejada);

              return {
                id: appDoc.id,
                name: nomeUser,
                email: perfil.email ?? "---",
                matricula: perfil.matricula ?? "---",
                team: teamLabel,
                rawTeam: app.equipeDesejada ?? "",
                cargoAtual: ROLE_LABELS[perfil.cargo] ?? perfil.cargo ?? "---",
                initials: getInitials(nomeUser),
                statusFinal: app.status ?? "pendente",
                lastStage: app.etapaAtual ?? "inscricao",
                etapaParou: STAGE_DISPLAY_LABELS[app.etapaAtual] ?? app.etapaAtual ?? "---",
                isFinalApproved: app.status === "aprovado" && app.etapaAtual === "case",
              };
            })
          );
        } else {
          // 2. Edição encerrada (applications foram limpas pela LGPD) -> reconstrói de users.pseHistory
          const usersSnap = await getDocs(collection(db, "users"));
          usersSnap.docs.forEach((userDoc) => {
            const perfil = userDoc.data();
            const history = Array.isArray(perfil.pseHistory) ? perfil.pseHistory : [];
            history.forEach((item, idx) => {
              const itemEdition = formatPseEdition(item?.edition);
              if (
                !editionFiltersSet.has(String(item?.edition ?? "").trim()) &&
                itemEdition !== formattedEdition
              ) {
                return;
              }

              const nomeUser = perfil.nome ?? "Sem nome";
              const statusFinal = item.status ?? "pendente";
              const lastStage = item.lastStage ?? "inscricao";

              participantes.push({
                id: `${userDoc.id}_${idx}`,
                name: nomeUser,
                email: perfil.email ?? "---",
                matricula: perfil.matricula ?? "---",
                team: getPseTeamOptionLabel(item.team),
                rawTeam: item.team ?? "",
                cargoAtual: ROLE_LABELS[perfil.cargo] ?? perfil.cargo ?? "---",
                initials: getInitials(nomeUser),
                statusFinal,
                lastStage,
                etapaParou: STAGE_DISPLAY_LABELS[lastStage] ?? lastStage,
                isFinalApproved: statusFinal === "aprovado" && lastStage === "case",
              });
            });
          });
        }

        const computedSummary = buildEditionSummaryFromEntries(
          participantes.map((p) => ({
            status: p.statusFinal,
            lastStage: p.lastStage,
            team: p.rawTeam || p.team,
          }))
        );

        const aprovados = participantes.filter((p) => p.isFinalApproved);
        const totalInscritos =
          participantes.length > 0 ? participantes.length : Number(safeEd.totalInscritos ?? 0);
        const totalAprovados =
          participantes.length > 0 ? aprovados.length : Number(safeEd.totalAprovados ?? 0);
        const funnel =
          Array.isArray(safeEd.funnel) && safeEd.funnel.length > 0
            ? safeEd.funnel
            : computedSummary.funnel;

        setData({
          nome,
          editionCode: formattedEdition,
          status: isActive ? "active" : "closed",
          dataInicio,
          dataFim,
          totalInscritos,
          totalAprovados,
          taxaConversao:
            totalInscritos > 0
              ? `${((totalAprovados / totalInscritos) * 100).toFixed(1)}%`
              : "0%",
          funnel,
          aprovados,
          participantes,
          source,
        });
      } catch (err) {
        console.error("[PseEditionDetails] Erro ao carregar detalhes:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchEditionDetails();
  }, [edicao]);

  const approvedTeamFilters = [
    "Todos",
    ...Array.from(
      new Set(
        data.aprovados
          .map((ap) => (ap.team ? ap.team.split(" - ")[0] : ""))
          .filter(Boolean)
      )
    ),
  ];

  const filteredAprovados = data.aprovados.filter((ap) => {
    return teamFilter === "Todos" || ap.team.includes(teamFilter);
  });

  const filteredParticipantes = data.participantes.filter((p) => {
    const term = participantSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      p.name.toLowerCase().includes(term) ||
      p.email.toLowerCase().includes(term) ||
      p.matricula.toLowerCase().includes(term)
    );
  });

  const statusBadgeMap = {
    aprovado: { label: "Aprovado 🏆", variant: "success" },
    reprovado: { label: "Reprovado ❌", variant: "danger" },
    desistiu: { label: "Desistiu ⚪", variant: "secondary" },
    pendente: { label: "Em Análise ⏳", variant: "warning" },
  };

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">

        {/* Cabeçalho com botão de voltar para o histórico */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Lista de Edições"
            variant="secondary"
            onClick={() => navigate("/admin/historico")}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title={`Relatório Geral • ${data.nome}`} initials={userInitials} />
          </div>
        </div>

        {/* Banner Consolidado da Edição */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                {data.status === "active" ? "Edição em Andamento" : "Edição Concluída & Arquivada"}
              </span>
              <Badge variant={data.status === "active" ? "warning" : "success"}>
                {data.status === "active" ? "Em Andamento" : "Processo Finalizado"}
              </Badge>
            </div>
            <h2 className="text-2xl font-bold text-text-primary mt-1">
              {data.nome} • Relatório de Gestão
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Edição {data.editionCode} • Período: {data.dataInicio} até {data.dataFim}
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-primary/20 text-center min-w-[90px]">
              <span className="text-[10px] font-bold uppercase text-text-secondary">Inscritos</span>
              <p className="text-xl font-headline font-bold text-text-primary">{data.totalInscritos}</p>
            </div>
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-success/30 text-center min-w-[90px]">
              <span className="text-[10px] font-bold uppercase text-success-dark">Aprovados</span>
              <p className="text-xl font-headline font-bold text-success-dark">{data.totalAprovados}</p>
            </div>
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-primary/20 text-center min-w-[90px]">
              <span className="text-[10px] font-bold uppercase text-primary">Conversão</span>
              <p className="text-xl font-headline font-bold text-primary">{data.taxaConversao}</p>
            </div>
          </div>
        </Card>

        {loading ? (
          <Card className="py-12 text-center text-text-secondary">
            <p className="text-sm animate-pulse">Carregando relatório da edição...</p>
          </Card>
        ) : (
          <>
            {/* Navegação por Abas (Funil vs Aprovados vs Prontuário) */}
            <Card className="flex items-center justify-between py-3">
              <div className="flex items-center gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab("funil")}
                  className={`
                    rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0
                    ${activeTab === "funil"
                      ? "bg-primary text-white shadow-sm"
                      : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                  `}
                >
                  📊 Funil & Estatísticas
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("aprovados")}
                  className={`
                    rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0
                    ${activeTab === "aprovados"
                      ? "bg-primary text-white shadow-sm"
                      : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                  `}
                >
                  👥 Trainees Aprovados ({data.aprovados.length})
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("prontuario")}
                  className={`
                    rounded-full px-4 py-2 text-sm font-bold transition-all duration-200 shrink-0
                    ${activeTab === "prontuario"
                      ? "bg-primary text-white shadow-sm"
                      : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                  `}
                >
                  📋 Prontuário & Auditoria
                </button>
              </div>
            </Card>

            {/* ABA 1: FUNIL & ESTATÍSTICAS DA EDIÇÃO */}
            {activeTab === "funil" && (
              <div className="flex flex-col gap-4">
                <Card className="p-5 flex flex-col gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-text-primary">Funil de Conversão do {data.nome}</h3>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Acompanhamento de retenção, reprovações e desistências por etapa do processo seletivo.
                    </p>
                  </div>

                  {/* Linhas do Funil */}
                  <div className="space-y-3 pt-2">
                    {data.funnel.map((item, idx) => (
                      <div key={idx} className="rounded-2xl border border-border/80 bg-background/50 p-4 flex flex-col gap-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="font-bold text-sm text-text-primary">{item.etapa}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-primary bg-primary-light px-2.5 py-0.5 rounded-full">
                              Retenção: {item.pct}
                            </span>
                            <strong className="text-base text-text-primary">{item.total} pessoas</strong>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary pt-1 border-t border-border/40">
                          <span>Avançaram: <strong className="text-success-dark">{item.retidos}</strong></span>
                          {item.reprovados > 0 && (
                            <span>Reprovados: <strong className="text-danger">{item.reprovados}</strong></span>
                          )}
                          {item.desistentes > 0 && (
                            <span>Desistentes: <strong className="text-text-muted">{item.desistentes}</strong></span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            )}

            {/* ABA 2: TRAINEES APROVADOS POR EQUIPE */}
            {activeTab === "aprovados" && (
              <div className="flex flex-col gap-4">
                {/* Filtro por equipe */}
                <Card className="flex items-center gap-2 overflow-x-auto py-3">
                  <span className="text-xs font-bold text-text-secondary shrink-0">Filtrar Equipe:</span>
                  {approvedTeamFilters.map((team) => (
                    <button
                      key={team}
                      type="button"
                      onClick={() => setTeamFilter(team)}
                      className={`
                        rounded-full px-3.5 py-1 text-xs font-bold transition-all duration-200 shrink-0
                        ${teamFilter === team
                          ? "bg-primary text-white shadow-sm"
                          : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                      `}
                    >
                      {team}
                    </button>
                  ))}
                </Card>

                {/* Grid dos Aprovados */}
                {filteredAprovados.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                    {filteredAprovados.map((ap) => (
                      <Card key={ap.id} className="flex flex-col justify-between gap-4 p-5 hover:border-primary/40 transition-all">
                        <div className="flex items-start gap-3">
                          <Avatar initials={ap.initials} size="md" />
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-text-primary text-base truncate">{ap.name}</h4>
                            <p className="text-xs text-text-secondary truncate">{ap.email} • {ap.matricula}</p>
                            <div className="mt-2 inline-block rounded-lg bg-primary-light/50 px-2 py-0.5 text-xs font-bold text-primary">
                              {ap.team}
                            </div>
                          </div>
                        </div>

                        <div className="border-t border-border/60 pt-2 text-xs text-text-secondary">
                          <span>Cargo Atual: </span>
                          <strong className="text-text-primary">{ap.cargoAtual}</strong>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <Card className="py-10 text-center text-text-secondary">
                    <p className="text-sm font-semibold">Nenhum trainee aprovado registrado nesta edição.</p>
                  </Card>
                )}
              </div>
            )}

            {/* ABA 3: PRONTUÁRIO DOS PARTICIPANTES (AUDITORIA) */}
            {activeTab === "prontuario" && (
              <div className="flex flex-col gap-4">
                <Card className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 py-3">
                  <div className="relative flex-1">
                    <Input
                      placeholder="Buscar participante por nome, e-mail ou matrícula..."
                      value={participantSearch}
                      onChange={(e) => setParticipantSearch(e.target.value)}
                    />
                  </div>
                </Card>

                {filteredParticipantes.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {filteredParticipantes.map((part) => (
                      <Card key={part.id} className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-5">
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          <Avatar initials={part.initials} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-text-primary text-base">{part.name}</h4>
                              <Badge variant={statusBadgeMap[part.statusFinal]?.variant || "secondary"}>
                                {statusBadgeMap[part.statusFinal]?.label || part.statusFinal}
                              </Badge>
                            </div>
                            <p className="text-xs text-text-secondary mt-0.5 break-words">
                              {part.email} • {part.matricula} • Equipe: <strong className="text-primary">{part.team}</strong>
                            </p>
                            <p className="text-xs text-text-secondary mt-1">
                              Última Etapa: <strong className="text-text-primary">{part.etapaParou}</strong>
                            </p>
                          </div>
                        </div>

                        <Button
                          variant="secondary"
                          className="shrink-0 text-xs py-1.5 px-3"
                          onClick={() => setSelectedParticipantForRecord(part)}
                        >
                          🔍 Ver Ficha Resumida
                        </Button>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <Card className="py-10 text-center text-text-secondary">
                    <p className="text-sm font-semibold">Nenhum participante encontrado para esta edição.</p>
                  </Card>
                )}
              </div>
            )}
          </>
        )}

      </div>

      {/* MODAL: PRONTUÁRIO RESUMIDO DO CANDIDATO */}
      <Modal
        open={!!selectedParticipantForRecord}
        onClose={() => setSelectedParticipantForRecord(null)}
        title={selectedParticipantForRecord ? `Ficha de Trajetória — ${selectedParticipantForRecord.name}` : ""}
      >
        {selectedParticipantForRecord && (
          <div className="flex flex-col gap-4 text-xs text-text-primary">
            <div className="flex items-center justify-between gap-2 flex-wrap rounded-xl bg-primary-light/30 p-3 border border-primary/20">
              <div>
                <p className="font-bold text-sm text-primary">{selectedParticipantForRecord.name}</p>
                <p className="text-text-secondary">{selectedParticipantForRecord.email} • {selectedParticipantForRecord.matricula}</p>
              </div>
              <Badge variant={statusBadgeMap[selectedParticipantForRecord.statusFinal]?.variant || "secondary"}>
                {statusBadgeMap[selectedParticipantForRecord.statusFinal]?.label || selectedParticipantForRecord.statusFinal}
              </Badge>
            </div>

            <div className="rounded-xl border border-border/70 bg-white p-3 space-y-1.5">
              <p>
                <strong>Equipe da Candidatura:</strong> {selectedParticipantForRecord.team}
              </p>
              <p>
                <strong>Última Etapa Registrada:</strong> {selectedParticipantForRecord.etapaParou}
              </p>
              <p>
                <strong>Cargo Atual no Sistema:</strong> {selectedParticipantForRecord.cargoAtual}
              </p>
            </div>

            {data.source === "history" && (
              <div className="rounded-xl border border-info/30 bg-info-light/30 p-3 text-xs text-text-secondary leading-relaxed">
                🔒 Notas detalhadas e pareceres individuais desta edição foram removidos no encerramento do PSE (limpeza LGPD). Apenas o histórico resumido em <code>users.pseHistory</code> é mantido.
              </div>
            )}
          </div>
        )}
      </Modal>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
