// ============================================================
// PseHistoryPage.jsx
// Tela Principal de Histórico de Processos Seletivos (/admin/historico)
//
// Como funciona a lógica para iniciantes:
//   1. Exibe a lista de todas as edições do PSE (atuais e passadas).
//   2. Permite filtrar por status (Todos, Em Andamento, Concluídos) e buscar por ano/semestre.
//   3. Cada card resume o total de inscritos, aprovados e taxa de conversão daquela edição.
//   4. O botão 'Ver Relatório & Trainees' leva à tela de detalhes daquela edição específica.
// ============================================================

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { useAuth } from "../../../app/auth/AuthContext";
import { formatPseEdition } from "../../../app/services/pseService";
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Input } from "../../../components/ui/Input/Input";
import { navigationItems } from "../../../app/config/navigation";

function formatTimestampDate(value) {
  if (!value) return "---";
  if (typeof value === "string") return value;
  const dateObj = typeof value.toDate === "function" ? value.toDate() : null;
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "---";
  return dateObj.toLocaleDateString("pt-BR");
}

function normalizeStatus(rawStatus) {
  if (rawStatus === "active" || rawStatus === "em_andamento") return "active";
  return "closed";
}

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

function HistoryIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PseHistoryPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [editions, setEditions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todos");

  const userInitials = (user?.name ?? "U")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Carregar edições do Firestore e reconstruir métricas a partir do resumo salvo, applications (ativa) e users.pseHistory (encerradas)
  useEffect(() => {
    const fetchEditions = async () => {
      try {
        setLoadError("");
        const [editionsSnap, usersSnap, appsSnap] = await Promise.all([
          getDocs(collection(db, "pse_editions")),
          getDocs(collection(db, "users")).catch(() => null),
          getDocs(collection(db, "applications")).catch(() => null),
        ]);

        // Indexa histórico enxuto (users.pseHistory) por edição normalizada (ex: "2026.2")
        const historyByEdition = {};
        if (usersSnap && !usersSnap.empty) {
          usersSnap.docs.forEach((userDoc) => {
            const history = Array.isArray(userDoc.data()?.pseHistory)
              ? userDoc.data().pseHistory
              : [];
            history.forEach((item) => {
              const key = formatPseEdition(item?.edition);
              if (!key || key === "---") return;
              if (!historyByEdition[key]) historyByEdition[key] = [];
              historyByEdition[key].push(item);
            });
          });
        }

        // Indexa inscrições ativas por edição normalizada
        const activeAppsByEdition = {};
        if (appsSnap && !appsSnap.empty) {
          appsSnap.docs.forEach((appDoc) => {
            const app = appDoc.data();
            const key = formatPseEdition(app?.edition);
            if (!key || key === "---") return;
            if (!activeAppsByEdition[key]) activeAppsByEdition[key] = [];
            activeAppsByEdition[key].push(app);
          });
        }

        const data = editionsSnap.docs.map((d) => {
          const e = d.data();
          const rawEdition = e.edition ?? e.edicao ?? "";
          const formattedEdition = formatPseEdition(rawEdition);
          const editionCode = formattedEdition !== "---" ? formattedEdition : "";
          const nome =
            e.nome ||
            e.edicao ||
            (editionCode ? `PSE IEEE CEFET ${editionCode}` : `PSE ${d.id.slice(0, 6)}`);
          const status = normalizeStatus(e.status);
          const ano = e.ano ?? (editionCode ? editionCode.split(".")[0] : "---");
          const dataInicio = e.dataInicio ?? formatTimestampDate(e.startedAt);
          const dataFim =
            status === "active"
              ? "Em andamento"
              : e.dataFim ?? formatTimestampDate(e.closedAt);

          const liveApps = editionCode ? activeAppsByEdition[editionCode] ?? [] : [];
          const archivedHistory = editionCode ? historyByEdition[editionCode] ?? [] : [];

          let totalInscritos = Number(e.totalInscritos ?? 0);
          let totalAprovados = Number(e.totalAprovados ?? 0);
          let equipesParticipantes = Array.isArray(e.equipesParticipantes)
            ? e.equipesParticipantes
            : [];

          // Para edição ativa, usa contagem ao vivo de applications
          if (status === "active" && liveApps.length > 0) {
            totalInscritos = liveApps.length;
            totalAprovados = liveApps.filter(
              (a) => a.status === "aprovado" && a.etapaAtual === "case"
            ).length;
            equipesParticipantes = Array.from(
              new Set(
                liveApps
                  .map((a) => (a.equipeDesejada ? getPseTeamOptionLabel(a.equipeDesejada) : null))
                  .filter(Boolean)
              )
            ).sort((a, b) => a.localeCompare(b, "pt-BR"));
          } else if (totalInscritos === 0 && archivedHistory.length > 0) {
            // Fallback para edições encerradas antes do salvamento do resumo em pse_editions
            totalInscritos = archivedHistory.length;
            totalAprovados = archivedHistory.filter(
              (h) => h.status === "aprovado" && h.lastStage === "case"
            ).length;
            equipesParticipantes = Array.from(
              new Set(
                archivedHistory
                  .map((h) => (h.team ? getPseTeamOptionLabel(h.team) : null))
                  .filter(Boolean)
              )
            ).sort((a, b) => a.localeCompare(b, "pt-BR"));
          }

          return {
            id: d.id,
            nome,
            editionCode: editionCode || "---",
            ano: String(ano),
            status,
            dataInicio,
            dataFim,
            startedAtMs: e.startedAt?.toMillis?.() ?? 0,
            totalInscritos,
            totalAprovados,
            taxaConversao:
              totalInscritos > 0
                ? `${((totalAprovados / totalInscritos) * 100).toFixed(1)}%`
                : "0%",
            descricao: e.descricao ?? "",
            equipesParticipantes,
          };
        });

        // Ordena: ativas primeiro, depois mais recentes por código/data
        data.sort((a, b) => {
          if (a.status !== b.status) return a.status === "active" ? -1 : 1;
          if (b.startedAtMs !== a.startedAtMs) return b.startedAtMs - a.startedAtMs;
          return b.editionCode.localeCompare(a.editionCode, "pt-BR");
        });

        setEditions(data);
      } catch (err) {
        console.error("[PseHistory] Erro ao carregar edições:", err);
        setLoadError("Não foi possível carregar as edições do PSE. Tente novamente.");
      } finally {
        setLoading(false);
      }
    };
    fetchEditions();
  }, []);

  // Filtro de busca e status das edições
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredEditions = editions.filter((edition) => {
    const matchesSearch =
      !normalizedSearch ||
      edition.nome.toLowerCase().includes(normalizedSearch) ||
      edition.editionCode.toLowerCase().includes(normalizedSearch) ||
      edition.ano.toLowerCase().includes(normalizedSearch) ||
      edition.descricao.toLowerCase().includes(normalizedSearch);

    const matchesStatus =
      statusFilter === "Todos" ||
      (statusFilter === "Em Andamento" && edition.status === "active") ||
      (statusFilter === "Concluídos" && edition.status === "closed");

    return matchesSearch && matchesStatus;
  });

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">

        {/* Cabeçalho com botão de voltar */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Central Admin"
            variant="secondary"
            onClick={() => navigate("/admin")}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Histórico de Processos Seletivos" initials={userInitials} />
          </div>
        </div>

        {/* Banner Explicativo */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <div className="flex items-center gap-2">
              <HistoryIcon />
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                Arquivo Histórico & Auditoria
              </span>
            </div>
            <h2 className="text-2xl font-bold text-text-primary mt-1">
              Edições do Processo Seletivo (PSE)
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Consulte dados consolidados, trainees aprovados por equipe e métricas de edições anteriores.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm border border-primary/20 text-center min-w-[110px]">
              <span className="text-xs font-bold uppercase text-text-secondary">Edições</span>
              <p className="text-2xl font-headline font-bold text-primary">{editions.length}</p>
            </div>
          </div>
        </Card>

        {loadError && (
          <Card className="border-error/40 bg-error-light/30 py-3 px-4 text-xs font-bold text-error">
            {loadError}
          </Card>
        )}

        {/* Barra de Busca e Filtro por Status */}
        <Card className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 py-3">
          <div className="relative flex-1">
            <Input
              placeholder="Buscar edição por nome ou ano (ex: 2025, 2026.1)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            {["Todos", "Em Andamento", "Concluídos"].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`
                  rounded-full px-4 py-2 text-xs font-bold transition-all duration-200 shrink-0
                  ${statusFilter === status
                    ? "bg-primary text-white shadow-sm"
                    : "bg-surface-muted text-text-secondary hover:bg-border/60 hover:text-text-primary"}
                `}
              >
                {status}
              </button>
            ))}
          </div>
        </Card>

        {/* Grid de Cards das Edições do PSE */}
        {loading ? (
          <Card className="py-12 text-center text-text-secondary">
            <p className="text-sm animate-pulse">Carregando edições do PSE...</p>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredEditions.length > 0 ? (
              filteredEditions.map((edition) => (
                <Card
                  key={edition.id}
                  className={`
                    min-w-0 flex flex-col justify-between gap-5 p-6 border transition-all duration-200
                    ${edition.status === "active"
                      ? "border-primary/40 bg-linear-to-br from-white via-primary-light/10 to-white shadow-sm ring-1 ring-primary/20"
                      : "border-border/80 bg-white hover:border-primary/40"}
                  `}
                >
                  <div className="flex flex-col gap-3 min-w-0">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-text-primary text-xl break-words">
                            {edition.nome}
                          </h3>
                          {edition.status === "active" ? (
                            <Badge variant="warning">Em Andamento</Badge>
                          ) : (
                            <Badge variant="success">Concluído</Badge>
                          )}
                        </div>
                        <p className="text-xs text-text-secondary mt-0.5">
                          Edição {edition.editionCode} • Período: {edition.dataInicio} até {edition.dataFim}
                        </p>
                      </div>
                    </div>

                    {edition.descricao && (
                      <p className="text-xs text-text-secondary leading-relaxed">
                        {edition.descricao}
                      </p>
                    )}

                    {/* Métricas Resumidas em Cards */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/50">
                      <div className="rounded-xl bg-surface-muted/60 p-2.5 text-center border border-border/40">
                        <span className="text-[10px] font-bold uppercase text-text-secondary block">Inscritos</span>
                        <strong className="text-sm font-bold text-text-primary">{edition.totalInscritos}</strong>
                      </div>
                      <div className="rounded-xl bg-success-light/30 p-2.5 text-center border border-success/20">
                        <span className="text-[10px] font-bold uppercase text-success-dark block">Aprovados</span>
                        <strong className="text-sm font-bold text-success-dark">{edition.totalAprovados}</strong>
                      </div>
                      <div className="rounded-xl bg-primary-light/40 p-2.5 text-center border border-primary/20">
                        <span className="text-[10px] font-bold uppercase text-primary block">Conversão</span>
                        <strong className="text-sm font-bold text-primary">{edition.taxaConversao}</strong>
                      </div>
                    </div>

                    {/* Equipes participantes */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-semibold text-text-secondary mr-1">Equipes:</span>
                      {edition.equipesParticipantes.length > 0 ? (
                        edition.equipesParticipantes.map((eq) => (
                          <span
                            key={eq}
                            className="rounded-md bg-background px-2 py-0.5 text-[10px] font-bold text-text-secondary border border-border/60"
                          >
                            {eq}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-text-muted italic">
                          Sem inscrições registradas
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Botão de Ação para Detalhes */}
                  <div className="border-t border-border/60 pt-4">
                    <Button
                      fullWidth
                      variant={edition.status === "active" ? "primary" : "secondary"}
                      className="flex items-center justify-center gap-2 shadow-xs"
                      onClick={() => navigate(`/admin/historico/${edition.id}`)}
                    >
                      <span>📊 Ver Relatório & Trainees da Edição</span>
                      <span aria-hidden="true">➔</span>
                    </Button>
                  </div>
                </Card>
              ))
            ) : (
              <Card className="col-span-full py-12 text-center text-text-secondary">
                <p className="text-base font-semibold">Nenhuma edição encontrada com os filtros selecionados.</p>
              </Card>
            )}
          </div>
        )}

      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
}
