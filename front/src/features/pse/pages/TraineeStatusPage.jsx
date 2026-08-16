// ============================================================
// TraineeStatusPage.jsx
// Tela de Feedback e Resultado Oficial da Etapa para o Trainee (/pse/status)
//
// Como funciona a lógica para iniciantes:
//   1. Exibe a mensagem oficial e o status do trainee na etapa atual do PSE.
//   2. Possui 3 estados visuais bem definidos:
//      - Aprovado (🟢): Parabéns e aviso para ficar atento às notificações.
//      - Reprovado (🔴): Mensagem acolhedora de encerramento do ciclo e convite para o próximo PSE.
//      - Pendente/Em Avaliação (⏳): Aviso de que a banca está consolidando os resultados.
//   3. Inclui um seletor no topo para que você possa alternar e testar os 3 estados facilmente!
// ============================================================

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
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

export function TraineeStatusPage() {
  const navigate = useNavigate();

  // DIDÁTICO: Estado para simulação visual dos cenários de feedback
  // 'aprovado' | 'reprovado' | 'pendente'
  const [simulatedStatus, setSimulatedStatus] = useState("aprovado");

  // Dados mockados do trainee logado
  const trainee = {
    name: "João Silva",
    matricula: "20261001ABC",
    email: "joao.silva@email.com",
    team: "WolfByte (IA & Web)",
    initials: "JS",
    currentStage: "Etapa 2: Dinâmica em Grupo",
    nextStage: "Etapa 3: Entrevistas Individuais",
  };

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-8">
        
        {/* Cabeçalho com botão de Voltar para a Home */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Home"
            variant="secondary"
            onClick={() => navigate("/home")}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Status da Candidatura" initials={trainee.initials} />
          </div>
        </div>

        {/* CONTROLE DIDÁTICO DE SIMULAÇÃO (Para testar visualmente os 3 estados) */}
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-surface-muted/60 border-primary/20">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary block">
              Seletor de Teste Visual (Modo Demonstração)
            </span>
            <p className="text-xs text-text-secondary mt-0.5">
              Alterne abaixo para visualizar como cada resposta de feedback aparecerá para o candidato:
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSimulatedStatus("aprovado")}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all duration-200 ${
                simulatedStatus === "aprovado"
                  ? "bg-success text-white shadow-xs"
                  : "bg-white text-text-secondary hover:bg-border/60"
              }`}
            >
              🟢 Aprovado
            </button>
            <button
              type="button"
              onClick={() => setSimulatedStatus("reprovado")}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all duration-200 ${
                simulatedStatus === "reprovado"
                  ? "bg-danger text-white shadow-xs"
                  : "bg-white text-text-secondary hover:bg-border/60"
              }`}
            >
              🔴 Não Selecionado
            </button>
            <button
              type="button"
              onClick={() => setSimulatedStatus("pendente")}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all duration-200 ${
                simulatedStatus === "pendente"
                  ? "bg-warning-dark text-white shadow-xs"
                  : "bg-white text-text-secondary hover:bg-border/60"
              }`}
            >
              ⏳ Em Avaliação
            </button>
          </div>
        </Card>

        {/* CARD PRINCIPAL DO CANDIDATO */}
        <Card className="flex items-center justify-between p-5 border-border/80">
          <div className="flex items-center gap-4">
            <Avatar initials={trainee.initials} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-text-primary">{trainee.name}</h3>
                <Badge variant="primary">PSE 2026.1</Badge>
              </div>
              <p className="text-xs text-text-secondary mt-0.5">
                Matrícula: <strong className="text-text-primary">{trainee.matricula}</strong> • Equipe: <strong className="text-primary">{trainee.team}</strong>
              </p>
            </div>
          </div>
        </Card>

        {/* ============================================================ */}
        {/* CENÁRIO 1: APROVADO NA ETAPA (VERDE / CELEBRAÇÃO)             */}
        {/* ============================================================ */}
        {simulatedStatus === "aprovado" && (
          <Card className="flex flex-col gap-6 p-6 sm:p-8 border-success/40 bg-linear-to-br from-success-light/30 via-white to-success-light/10 shadow-md">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-success text-white shadow-md text-2xl">
                🎉
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Badge variant="success">Resultado Oficial: Aprovado!</Badge>
                  <span className="text-xs font-bold text-success-dark">Etapa 2 Concluída</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-headline font-bold text-text-primary mt-1.5">
                  Parabéns, {trainee.name}!
                </h2>
                <p className="text-sm text-text-secondary mt-1 leading-relaxed">
                  Temos o prazer de informar que você foi <strong className="text-success-dark">APROVADO(A)</strong> na etapa de Dinâmica em Grupo do PSE 2026.1 e avançou para as <strong className="text-primary">{trainee.nextStage}</strong>!
                </p>
              </div>
            </div>

            {/* Aviso Simples de Notificações */}
            <div className="rounded-2xl border border-success/30 bg-white p-4 flex items-center gap-3 shadow-xs">
              <span className="text-2xl">🔔</span>
              <p className="text-xs text-text-primary font-medium leading-relaxed">
                Fique atento às notificações da plataforma para os próximos avisos e orientações da etapa!
              </p>
            </div>

            {/* Botões de Ação */}
            <div className="flex items-center justify-end pt-2 border-t border-success/20">
              <Button
                variant="primary"
                onClick={() => navigate("/home")}
                className="shadow-md"
              >
                🏠 Voltar para a Home
              </Button>
            </div>
          </Card>
        )}

        {/* ============================================================ */}
        {/* CENÁRIO 2: NÃO SELECIONADO / REPROVADO (ACOLHIMENTO)        */}
        {/* ============================================================ */}
        {simulatedStatus === "reprovado" && (
          <Card className="flex flex-col gap-6 p-6 sm:p-8 border-border bg-linear-to-br from-surface via-white to-surface-muted/40 shadow-xs">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-surface-muted text-text-secondary border border-border text-2xl">
                ✉️
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">Processo Seletivo 2026.1</Badge>
                  <span className="text-xs font-bold text-text-muted">Resultado da Etapa 2</span>
                </div>
                <h2 className="text-2xl font-headline font-bold text-text-primary mt-1.5">
                  Olá, {trainee.name}
                </h2>
                <p className="text-sm text-text-secondary mt-1 leading-relaxed">
                  Agradecemos imensamente sua dedicação, tempo e participação na Dinâmica em Grupo do Processo Seletivo 2026.1 do Ramo Estudantil IEEE.
                </p>
              </div>
            </div>

            {/* Mensagem Acolhedora Construtiva */}
            <div className="rounded-2xl border border-border/80 bg-white p-5 flex flex-col gap-3">
              <h4 className="font-bold text-text-primary text-sm">Aviso de Encerramento do Processo:</h4>
              <p className="text-xs text-text-secondary leading-relaxed">
                Infelizmente, você não foi selecionado(a) para avançar para as próximas fases nesta edição. Sabemos o quanto você se dedicou e gostaríamos de reforçar que esta decisão não invalida seu potencial!
              </p>
              
              <div className="mt-2 rounded-xl bg-primary-light/30 p-3.5 border border-primary/20 flex flex-col gap-1.5">
                <span className="text-xs font-bold text-primary">💡 O seu contato com o IEEE continua!</span>
                <p className="text-xs text-text-primary leading-relaxed">
                  Nossos workshops abertos, eventos técnicos e palestras continuarão acontecendo durante todo o semestre. Além disso, te incentivamos fortemente a tentar novamente no <strong>PSE 2026.2</strong>!
                </p>
              </div>
            </div>

            {/* Botão de Retorno */}
            <div className="flex items-center justify-end pt-2 border-t border-border/60">
              <Button
                variant="primary"
                onClick={() => navigate("/home")}
                className="shadow-xs"
              >
                🏠 Voltar para a Página Principal
              </Button>
            </div>
          </Card>
        )}

        {/* ============================================================ */}
        {/* CENÁRIO 3: EM AVALIAÇÃO / AGUARDANDO DIVULGAÇÃO              */}
        {/* ============================================================ */}
        {simulatedStatus === "pendente" && (
          <Card className="flex flex-col gap-5 p-6 sm:p-8 border-warning/40 bg-warning-light/20">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-warning text-white shadow-sm text-xl">
                ⏳
              </div>
              <div className="flex-1">
                <Badge variant="warning">Em Processamento</Badge>
                <h2 className="text-xl font-bold text-text-primary mt-1">
                  Sua avaliação está sendo consolidada
                </h2>
                <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                  Sua participação na {trainee.currentStage} foi concluída com sucesso! A banca avaliadora e a coordenação do PSE estão finalizando a apuração das notas.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-warning/30 bg-white p-4 text-xs text-text-secondary">
              <p>🔔 Assim que o resultado oficial for homologado pelos gestores, você receberá uma notificação aqui no portal com as orientações da etapa.</p>
            </div>

            <div className="flex justify-end pt-2 border-t border-warning/30">
              <Button variant="primary" onClick={() => navigate("/home")}>
                🏠 Voltar para a Home
              </Button>
            </div>
          </Card>
        )}

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
