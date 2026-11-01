// ============================================================
// TraineeStatusPage.jsx
// Tela de Feedback e Resultado Oficial da Etapa para o Trainee (/pse/status)
// Busca os dados reais da inscrição do candidato no Firestore.
// ============================================================

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs, limit } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { navigationItems } from "../../../app/config/navigation";
import { useAuth } from "../../../app/auth/AuthContext";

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
  const { user, activePse } = useAuth();

  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);

  // Buscar a inscrição real do candidato logado
  useEffect(() => {
    if (!user?.id || !activePse) {
      setLoading(false);
      return;
    }
    const fetchApplication = async () => {
      const q = query(
        collection(db, 'applications'),
        where('userId', '==', user.id),
        where('edition', '==', activePse.edition),
        limit(1)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        setApplication({ id: snap.docs[0].id, ...snap.docs[0].data() });
      }
      setLoading(false);
    };
    fetchApplication();
  }, [user]);

  const initials = user?.name
    ? user.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : '??';

  // DIDÁTICO: O candidato só vê a desclassificação quando ela for homologada oficialmente na virada de etapa (user.pseStatus).
  // Durante a etapa em andamento, as avaliações permanecem em sigilo como "pendente".
  const status = (user?.pseStatus === 'reprovado' || user?.pseStatus === 'desistiu')
    ? user.pseStatus
    : 'pendente';
  const etapaAtual = application?.etapaAtual ?? 'inscricao';

  const etapaLabels = {
    inscricao: 'Etapa 1: Inscrição',
    dinamica: 'Etapa 2: Dinâmica em Grupo',
    entrevista: 'Etapa 3: Entrevista Individual',
    case: 'Etapa 4: Case & Capacitação',
  };

  const proximaEtapa = {
    inscricao: 'Etapa 2: Dinâmica em Grupo',
    dinamica: 'Etapa 3: Entrevistas Individuais',
    entrevista: 'Etapa 4: Case & Capacitação',
    case: 'Aprovação Final 🏆',
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando status...</p>
      </main>
    );
  }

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
            <DashboardHeader title="Status da Candidatura" initials={initials} />
          </div>
        </div>

        {/* CARD PRINCIPAL DO CANDIDATO */}
        <Card className="flex items-center justify-between p-5 border-border/80">
          <div className="flex items-center gap-4">
            <Avatar initials={initials} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-text-primary">{user?.name ?? 'Candidato'}</h3>
                <Badge variant="primary">PSE {activePse?.edition}</Badge>
              </div>
              <p className="text-xs text-text-secondary mt-0.5">
                Matrícula: <strong className="text-text-primary">{user?.matricula ?? '---'}</strong> • Equipe: <strong className="text-primary">{application?.equipeDesejada ?? '---'}</strong>
              </p>
            </div>
          </div>
        </Card>

        {/* Caso não tenha inscrição */}
        {!application && (
          <Card className="flex flex-col gap-4 p-6 border-border">
            <p className="text-sm text-text-secondary">Nenhuma inscrição encontrada para a edição {activePse?.edition}.</p>
            <Button variant="primary" onClick={() => navigate("/home")}>
              🏠 Voltar para a Home
            </Button>
          </Card>
        )}

        {/* ============================================================ */}
        {/* CENÁRIO 1: APROVADO NA ETAPA (VERDE / CELEBRAÇÃO)             */}
        {/* ============================================================ */}
        {application && status === "aprovado" && (
          <Card className="flex flex-col gap-6 p-6 sm:p-8 border-success/40 bg-linear-to-br from-success-light/30 via-white to-success-light/10 shadow-md">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-success text-white shadow-md text-2xl">
                🎉
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Badge variant="success">Resultado Oficial: Aprovado!</Badge>
                  <span className="text-xs font-bold text-success-dark">{etapaLabels[etapaAtual]} Concluída</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-headline font-bold text-text-primary mt-1.5">
                  Parabéns, {user?.name}!
                </h2>
                <p className="text-sm text-text-secondary mt-1 leading-relaxed">
                  Temos o prazer de informar que você foi <strong className="text-success-dark">APROVADO(A)</strong> na etapa de {etapaLabels[etapaAtual]} do PSE {activePse?.edition} e avançou para as <strong className="text-primary">{proximaEtapa[etapaAtual]}</strong>!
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
        {application && status === "reprovado" && (
          <Card className="flex flex-col gap-6 p-6 sm:p-8 border-border bg-linear-to-br from-surface via-white to-surface-muted/40 shadow-xs">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-surface-muted text-text-secondary border border-border text-2xl">
                ✉️
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">Processo Seletivo {activePse?.edition}</Badge>
                  <span className="text-xs font-bold text-text-muted">Resultado da {etapaLabels[etapaAtual]}</span>
                </div>
                <h2 className="text-2xl font-headline font-bold text-text-primary mt-1.5">
                  Olá, {user?.name}
                </h2>
                <p className="text-sm text-text-secondary mt-1 leading-relaxed">
                  Agradecemos imensamente sua dedicação, tempo e participação na {etapaLabels[etapaAtual]} do Processo Seletivo {activePse?.edition} do Ramo Estudantil IEEE.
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
                  Nossos workshops abertos, eventos técnicos e palestras continuarão acontecendo durante todo o semestre. Além disso, te incentivamos fortemente a tentar novamente no próximo PSE!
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
        {/* CENÁRIO 2.5: DESISTÊNCIA REGISTRADA                          */}
        {/* ============================================================ */}
        {application && status === "desistiu" && (
          <Card className="flex flex-col gap-6 p-6 sm:p-8 border-border bg-linear-to-br from-surface via-white to-surface-muted/40 shadow-xs">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-surface-muted text-text-secondary border border-border text-2xl">
                👋
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">Processo Seletivo {activePse?.edition}</Badge>
                  <span className="text-xs font-bold text-text-muted">Desistência da {etapaLabels[etapaAtual]}</span>
                </div>
                <h2 className="text-2xl font-headline font-bold text-text-primary mt-1.5">
                  Olá, {user?.name}
                </h2>
                <p className="text-sm text-text-secondary mt-1 leading-relaxed">
                  Sua desistência da {etapaLabels[etapaAtual]} do Processo Seletivo {activePse?.edition} foi registrada com sucesso.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-border/80 bg-white p-5 flex flex-col gap-3">
              <h4 className="font-bold text-text-primary text-sm">Encerramento da Participação:</h4>
              <p className="text-xs text-text-secondary leading-relaxed">
                Você não possui mais etapas ativas nesta edição do PSE. Agradecemos pelo seu tempo e interesse no Ramo Estudantil IEEE, e te incentivamos a se inscrever em nossos próximos editais!
              </p>
            </div>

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
        {application && status === "pendente" && (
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
                  Sua participação na {etapaLabels[etapaAtual]} foi concluída com sucesso! A banca avaliadora e a coordenação do PSE estão finalizando a apuração das notas.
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
