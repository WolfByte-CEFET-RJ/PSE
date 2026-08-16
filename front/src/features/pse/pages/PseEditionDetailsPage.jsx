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

import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Input } from "../../../components/ui/Input/Input";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Modal } from "../../../components/ui/Modal/Modal";
import { navigationItems } from "../../platform/home/mocks/home.data";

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

// Dados simulados da edição 2025.2 (adaptável dinamicamente)
const mockEditionData = {
  "2025.2": {
    edicao: "PSE 2025.2",
    status: "concluido",
    dataInicio: "15/07/2025",
    dataFim: "15/12/2025",
    totalInscritos: 142,
    totalAprovados: 42,
    taxaConversao: "29.5%",
    funnel: [
      { etapa: "1. Inscrições", total: 142, retidos: 125, reprovados: 17, desistentes: 0, pct: "100%" },
      { etapa: "2. Dinâmicas de Grupo", total: 125, retidos: 80, reprovados: 40, desistentes: 5, pct: "88.0%" },
      { etapa: "3. Entrevistas Individuais", total: 80, retidos: 55, reprovados: 23, desistentes: 2, pct: "56.3%" },
      { etapa: "4. Case Prático & Capacitações", total: 55, retidos: 42, reprovados: 13, desistentes: 0, pct: "38.7%" },
      { etapa: "🏆 Trainees Aprovados Finais", total: 42, retidos: 42, reprovados: 0, desistentes: 0, pct: "29.5%" },
    ],
    aprovados: [
      { id: "ap-1", name: "Lucas Mendes", email: "lucas.m@email.com", matricula: "20252001LM", team: "WolfByte (IA & Web)", initials: "LM", cargoAtual: "Desenvolvedor Frontend" },
      { id: "ap-2", name: "Beatriz Costa", email: "beatriz.c@email.com", matricula: "20252002BC", team: "WolfBotz (Robótica)", initials: "BC", cargoAtual: "Projetista Mecânica" },
      { id: "ap-3", name: "Gabriel Almeida", email: "gabriel.a@email.com", matricula: "20252003GA", team: "RocketWolf (Aeroespacial)", initials: "GA", cargoAtual: "Membro de Aerodinâmica" },
      { id: "ap-4", name: "Juliana Paiva", email: "juliana.p@email.com", matricula: "20252004JP", team: "WolfByte (IA & Web)", initials: "JP", cargoAtual: "Desenvolvedora Backend" },
      { id: "ap-5", name: "Felipe Rocha", email: "felipe.r@email.com", matricula: "20252005FR", team: "SocialWolf (SSIT)", initials: "FR", cargoAtual: "Coordenador de Projetos" },
      { id: "ap-6", name: "Camila Torres", email: "camila.t@email.com", matricula: "20252006CT", team: "Gestão Geral", initials: "CT", cargoAtual: "Gestora de Pessoas" },
    ],
    participantes: [
      {
        id: "part-1",
        name: "Lucas Mendes",
        email: "lucas.m@email.com",
        matricula: "20252001LM",
        team: "WolfByte (IA & Web)",
        initials: "LM",
        statusFinal: "aprovado",
        etapaParou: "Aprovado Final 🏆",
        dinamicaNota: 4.8,
        dinamicaParecer: "Excelente capacidade de liderança técnica e cooperação.",
        entrevistaParecer: "Conhecimento sólido em React e forte alinhamento com a cultura.",
        caseFrequencia: "100% (4 de 4)",
        caseNota: "9.5 / 10.0",
        obsGestao: "Promovido a desenvolvedor titular da WolfByte após o PSE.",
      },
      {
        id: "part-2",
        name: "Rodrigo Santoro",
        email: "rodrigo.s@email.com",
        matricula: "20252007RS",
        team: "WolfBotz (Robótica)",
        initials: "RS",
        statusFinal: "reprovado",
        etapaParou: "Entrevista Individual",
        dinamicaNota: 4.2,
        dinamicaParecer: "Boa comunicação em grupo.",
        entrevistaParecer: "Não possuía disponibilidade de horário mínima semanal.",
        caseFrequencia: "-",
        caseNota: "-",
        obsGestao: "Recomendado tentar novamente no próximo semestre.",
      },
      {
        id: "part-3",
        name: "Mariana Lima",
        email: "mariana.l@email.com",
        matricula: "20252008ML",
        team: "RocketWolf (Aeroespacial)",
        initials: "ML",
        statusFinal: "desistiu",
        etapaParou: "Dinâmica em Grupo",
        dinamicaNota: "-",
        dinamicaParecer: "-",
        entrevistaParecer: "-",
        caseFrequencia: "-",
        caseNota: "-",
        obsGestao: "Desistência voluntária por choque de estágio.",
      },
    ],
  },
};

export function PseEditionDetailsPage() {
  const { edicao } = useParams();
  const navigate = useNavigate();

  // 'funil' | 'aprovados' | 'prontuario'
  const [activeTab, setActiveTab] = useState("funil");
  const [teamFilter, setTeamFilter] = useState("Todos");
  const [participantSearch, setParticipantSearch] = useState("");
  const [selectedParticipantForRecord, setSelectedParticipantForRecord] = useState(null);

  // Busca dados da edição ou usa fallback 2025.2 como padrão
  const data = mockEditionData[edicao] || {
    ...mockEditionData["2025.2"],
    edicao: `PSE ${edicao}`,
  };

  const filteredAprovados = data.aprovados.filter((ap) => {
    return teamFilter === "Todos" || ap.team.includes(teamFilter);
  });

  const filteredParticipantes = data.participantes.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(participantSearch.toLowerCase()) ||
      p.email.toLowerCase().includes(participantSearch.toLowerCase()) ||
      p.matricula.toLowerCase().includes(participantSearch.toLowerCase());
    return matchesSearch;
  });

  const statusBadgeMap = {
    aprovado: { label: "Aprovado 🏆", variant: "success" },
    reprovado: { label: "Reprovado ❌", variant: "danger" },
    desistiu: { label: "Desistiu ⚪", variant: "secondary" },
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
            <DashboardHeader title={`Relatório Geral • ${data.edicao}`} initials="RF" />
          </div>
        </div>

        {/* Banner Consolidado da Edição */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-primary/20 bg-primary-light/30 py-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                Edição Concluída & Arquivada
              </span>
              <Badge variant="success">Processo Finalizado</Badge>
            </div>
            <h2 className="text-2xl font-bold text-text-primary mt-1">
              {data.edicao} • Relatório de Gestão
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Período de execução: {data.dataInicio} até {data.dataFim}
            </p>
          </div>

          <div className="flex items-center gap-3">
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
                <h3 className="text-lg font-bold text-text-primary">Funil de Conversão do {data.edicao}</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Acompanhamento de retenção, reprovações e desistências por etapa do processo seletivo.
                </p>
              </div>

              {/* Linhas do Funil */}
              <div className="space-y-3 pt-2">
                {data.funnel.map((item, idx) => (
                  <div key={idx} className="rounded-2xl border border-border/80 bg-background/50 p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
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
              {["Todos", "WolfByte", "WolfBotz", "RocketWolf", "SocialWolf", "Gestão"].map((team) => (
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

            <div className="flex flex-col gap-3">
              {filteredParticipantes.map((part) => (
                <Card key={part.id} className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-5">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <Avatar initials={part.initials} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-text-primary text-base">{part.name}</h4>
                        <Badge variant={statusBadgeMap[part.statusFinal]?.variant || "secondary"}>
                          {statusBadgeMap[part.statusFinal]?.label}
                        </Badge>
                      </div>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {part.email} • {part.matricula} • Equipe: <strong className="text-primary">{part.team}</strong>
                      </p>
                      <p className="text-xs text-text-secondary mt-1">
                        Status no Processo: <strong className="text-text-primary">{part.etapaParou}</strong>
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    className="shrink-0 text-xs py-1.5 px-3"
                    onClick={() => setSelectedParticipantForRecord(part)}
                  >
                    🔍 Ver Ficha Completa
                  </Button>
                </Card>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* MODAL: PRONTUÁRIO / LINHA DO TEMPO DO CANDIDATO */}
      <Modal
        open={!!selectedParticipantForRecord}
        onClose={() => setSelectedParticipantForRecord(null)}
        title={selectedParticipantForRecord ? `Ficha de Trajetória — ${selectedParticipantForRecord.name}` : ""}
      >
        {selectedParticipantForRecord && (
          <div className="flex flex-col gap-4 text-xs text-text-primary">
            {/* Topo do Modal */}
            <div className="flex items-center justify-between rounded-xl bg-primary-light/30 p-3 border border-primary/20">
              <div>
                <p className="font-bold text-sm text-primary">{selectedParticipantForRecord.name}</p>
                <p className="text-text-secondary">{selectedParticipantForRecord.email} • {selectedParticipantForRecord.matricula}</p>
              </div>
              <Badge variant={statusBadgeMap[selectedParticipantForRecord.statusFinal]?.variant || "secondary"}>
                {statusBadgeMap[selectedParticipantForRecord.statusFinal]?.label}
              </Badge>
            </div>

            {/* Linha do Tempo de Avaliações */}
            <div className="space-y-3">
              <h4 className="font-bold text-xs uppercase tracking-wider text-text-secondary">Histórico de Etapas no {data.edicao}:</h4>

              {/* 1. Inscrição */}
              <div className="rounded-xl border border-border/70 bg-white p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-text-primary text-xs">📌 1. Inscrição Inicial</span>
                  <Badge variant="success">Homologada</Badge>
                </div>
                <p className="text-xs text-text-secondary">
                  Equipe Alocada: <strong className="text-primary">{selectedParticipantForRecord.team}</strong>
                </p>
              </div>

              {/* 2. Dinâmica em Grupo */}
              <div className="rounded-xl border border-border/70 bg-white p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-text-primary text-xs">👥 2. Dinâmica em Grupo</span>
                  <span className="text-[11px] font-bold text-primary">Nota: {selectedParticipantForRecord.dinamicaNota}</span>
                </div>
                <p className="text-xs text-text-secondary italic">
                  Parecer da Banca: "{selectedParticipantForRecord.dinamicaParecer}"
                </p>
              </div>

              {/* 3. Entrevista Individual */}
              <div className="rounded-xl border border-border/70 bg-white p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-text-primary text-xs">🎙️ 3. Entrevista Individual</span>
                </div>
                <p className="text-xs text-text-secondary italic">
                  Parecer do Entrevistador: "{selectedParticipantForRecord.entrevistaParecer}"
                </p>
              </div>

              {/* 4. Case & Capacitações */}
              <div className="rounded-xl border border-border/70 bg-white p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-text-primary text-xs">🛠️ 4. Case Prático & Capacitações</span>
                  <span className="text-[11px] font-bold text-primary">Frequência: {selectedParticipantForRecord.caseFrequencia}</span>
                </div>
                <p className="text-xs text-text-secondary">
                  Nota do Projeto: <strong className="text-text-primary">{selectedParticipantForRecord.caseNota}</strong>
                </p>
              </div>

              {/* Observação Interna da Gestão */}
              {selectedParticipantForRecord.obsGestao && (
                <div className="rounded-xl border border-primary/30 bg-primary-light/20 p-3">
                  <span className="font-bold text-primary uppercase text-[10px] block mb-1">
                    📝 Observação Final da Gestão:
                  </span>
                  <p className="text-xs text-text-primary font-medium">
                    "{selectedParticipantForRecord.obsGestao}"
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
