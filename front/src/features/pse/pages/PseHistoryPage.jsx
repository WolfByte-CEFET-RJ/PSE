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

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Input } from "../../../components/ui/Input/Input";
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

// Dados simulados das edições do PSE (corresponde à tabela PROCESSOS_SELETIVOS)
const mockEditions = [
  {
    id: "2026.1",
    edicao: "PSE 2026.1",
    ano: 2026,
    semestre: "1º Semestre",
    status: "em_andamento",
    dataInicio: "01/08/2026",
    dataFim: "31/08/2026",
    totalInscritos: 120,
    totalAprovados: 45,
    taxaConversao: "37.5%",
    descricao: "Edição atual em andamento no Ramo Estudantil IEEE.",
    equipesParticipantes: ["WolfByte", "WolfBotz", "RocketWolf", "FótonWolf", "Gestão"],
  },
  {
    id: "2025.2",
    edicao: "PSE 2025.2",
    ano: 2025,
    semestre: "2º Semestre",
    status: "concluido",
    dataInicio: "15/07/2025",
    dataFim: "15/12/2025",
    totalInscritos: 142,
    totalAprovados: 42,
    taxaConversao: "29.5%",
    descricao: "Edição do segundo semestre de 2025. Foco em expansão das equipes técnicas.",
    equipesParticipantes: ["WolfByte", "WolfBotz", "RocketWolf", "SocialWolf", "Gestão"],
  },
  {
    id: "2025.1",
    edicao: "PSE 2025.1",
    ano: 2025,
    semestre: "1º Semestre",
    status: "concluido",
    dataInicio: "01/02/2025",
    dataFim: "08/07/2025",
    totalInscritos: 118,
    totalAprovados: 36,
    taxaConversao: "30.5%",
    descricao: "Edição com recorde de inscritos na área de Robótica e Computação.",
    equipesParticipantes: ["WolfByte", "WolfBotz", "RocketWolf", "WIE", "Gestão"],
  },
  {
    id: "2024.2",
    edicao: "PSE 2024.2",
    ano: 2024,
    semestre: "2º Semestre",
    status: "concluido",
    dataInicio: "01/08/2024",
    dataFim: "10/12/2024",
    totalInscritos: 95,
    totalAprovados: 28,
    taxaConversao: "29.4%",
    descricao: "Primeira edição com o novo modelo unificado de capacitações técnicas.",
    equipesParticipantes: ["WolfByte", "WolfBotz", "RocketWolf", "Gestão"],
  },
];

export function PseHistoryPage() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todos");

  // Filtro de busca e status das edições
  const filteredEditions = mockEditions.filter((edition) => {
    const matchesSearch =
      edition.edicao.toLowerCase().includes(searchTerm.toLowerCase()) ||
      edition.ano.toString().includes(searchTerm) ||
      edition.descricao.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === "Todos" ||
      (statusFilter === "Em Andamento" && edition.status === "em_andamento") ||
      (statusFilter === "Concluídos" && edition.status === "concluido");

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
            <DashboardHeader title="Histórico de Processos Seletivos" initials="RF" />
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
              <p className="text-2xl font-headline font-bold text-primary">{mockEditions.length}</p>
            </div>
          </div>
        </Card>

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
        <div className="grid gap-4 md:grid-cols-2">
          {filteredEditions.length > 0 ? (
            filteredEditions.map((edition) => (
              <Card
                key={edition.id}
                className={`
                  flex flex-col justify-between gap-5 p-6 border transition-all duration-200
                  ${edition.status === "em_andamento"
                    ? "border-primary/40 bg-linear-to-br from-white via-primary-light/10 to-white shadow-sm ring-1 ring-primary/20"
                    : "border-border/80 bg-white hover:border-primary/40"}
                `}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-text-primary text-xl">{edition.edicao}</h3>
                        {edition.status === "em_andamento" ? (
                          <Badge variant="warning">Em Andamento</Badge>
                        ) : (
                          <Badge variant="success">Concluído</Badge>
                        )}
                      </div>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {edition.semestre} • Período: {edition.dataInicio} até {edition.dataFim}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-text-secondary leading-relaxed">
                    {edition.descricao}
                  </p>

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
                    {edition.equipesParticipantes.map((eq) => (
                      <span
                        key={eq}
                        className="rounded-md bg-background px-2 py-0.5 text-[10px] font-bold text-text-secondary border border-border/60"
                      >
                        {eq}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Botão de Ação para Detalhes */}
                <div className="border-t border-border/60 pt-4">
                  <Button
                    fullWidth
                    variant={edition.status === "em_andamento" ? "primary" : "secondary"}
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

      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
}
