import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../../app/config/navigation";
import { useAuth } from "../../../app/auth/AuthContext";

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 text-primary" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.45 1-1 1H8v4h8v-4h-1c-.55 0-1-.45-1-1v-2.34M7 4h10v6a5 5 0 0 1-10 0V4Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TraineeCasePage() {
  const navigate = useNavigate();
  const { user, activePse } = useAuth();

  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCaseStatus() {
      if (!activePse || !user) {
        setLoading(false);
        return;
      }

      try {
        const q = query(
          collection(db, "applications"),
          where("edition", "==", activePse.edition),
          where("userId", "==", user.id)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          setApplication(snap.docs[0].data());
        }
      } catch (err) {
        // console.error("[TraineeCase] Erro ao buscar dados do Case:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchCaseStatus();
  }, [activePse, user]);

  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-text-secondary animate-pulse">Carregando informações do Case...</p>
      </main>
    );
  }

  // DIDÁTICO: O encerramento oficial só ocorre quando user.pseStatus foi consolidado no encerramento do PSE
  const effectiveStatus = user?.pseStatus;
  if (effectiveStatus === 'reprovado' || effectiveStatus === 'desistiu') {
    return (
      <main className="min-h-screen bg-background pb-28 flex items-center justify-center p-4">
        <Card className="max-w-md text-center p-8 flex flex-col items-center gap-4 border-warning/40 bg-warning-light/20 shadow-md">
          <span className="text-5xl">{effectiveStatus === 'desistiu' ? '👋' : '💪'}</span>
          <h2 className="text-xl font-bold text-text-primary">
            {effectiveStatus === 'desistiu' ? 'Desistência Registrada' : 'Acesso Encerrado'}
          </h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            {effectiveStatus === 'desistiu'
              ? 'Você registrou desistência desta edição do PSE e não possui mais acesso ao Case Prático.'
              : 'Você não avançou para esta etapa do Processo Seletivo. Agradecemos imensamente sua dedicação e participação!'}
          </p>
          <Button variant="primary" onClick={() => navigate('/home')}>
            Voltar para a Página Inicial
          </Button>
        </Card>
      </main>
    );
  }

  const status = application?.status || "pendente";
  const team = application?.equipeDesejada || "Sua Equipe";

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">
        
        {/* Cabeçalho */}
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
            <DashboardHeader title="Case Prático" initials="RF" />
          </div>
        </div>

        {/* Banner Informativo */}
        <Card className="flex items-center gap-4 border-primary/20 bg-primary-light/30 p-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-xs">
            <TrophyIcon />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                Etapa 4 • Final
              </span>
              <Badge variant="primary">{team}</Badge>
            </div>
            <h2 className="text-xl font-bold text-text-primary mt-0.5">
              Case Prático & Capacitação
            </h2>
            <p className="text-xs text-text-secondary">
              Esta é a etapa final eliminatória do Processo Seletivo.
            </p>
          </div>
        </Card>

        {/* Card de Status da Decisão */}
        {status === "aprovado" && (
          <Card className="border-success/30 bg-success-light/30 py-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase text-success">Decisão da Banca</span>
                <h3 className="text-xl font-bold text-text-primary mt-0.5">Aprovado no Case! 🎉</h3>
                <p className="text-xs text-text-secondary mt-1">
                  Parabéns! Seu desempenho no Case foi aprovado. Ao encerramento oficial do PSE, você será oficializado como Membro Efetivo da equipe <strong>{team}</strong>!
                </p>
              </div>
              <Badge variant="success" className="self-start sm:self-center text-sm py-1 px-3">
                Aprovado ✅
              </Badge>
            </div>
          </Card>
        )}

        {status === "pendente" && (
          <Card className="border-warning/40 bg-warning-light/30 py-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase text-warning-dark">Status da Etapa</span>
                <h3 className="text-xl font-bold text-text-primary mt-0.5">Case em Avaliação ⏳</h3>
                <p className="text-xs text-text-secondary mt-1">
                  Seu case e participação nas capacitações estão sendo acompanhados pelos líderes da equipe <strong>{team}</strong>. Fique atento às orientações da sua equipe.
                </p>
              </div>
              <Badge variant="warning" className="self-start sm:self-center text-sm py-1 px-3">
                Em Andamento
              </Badge>
            </div>
          </Card>
        )}

        {status === "reprovado" && (
          <Card className="border-error/30 bg-error-light/20 py-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase text-error">Resultado</span>
                <h3 className="text-xl font-bold text-text-primary mt-0.5">Não Aprovado nesta Edição</h3>
                <p className="text-xs text-text-secondary mt-1">
                  Agradecemos imensamente sua dedicação até a etapa final do PSE. Não desanime e continue acompanhando as próximas oportunidades do Ramo Estudantil IEEE!
                </p>
              </div>
              <Badge variant="danger" className="self-start sm:self-center text-sm py-1 px-3">
                Não Aprovado ❌
              </Badge>
            </div>
          </Card>
        )}

        {/* Card de Orientações do Case */}
        <Card className="p-6 flex flex-col gap-3">
          <h3 className="font-bold text-base text-text-primary">Sobre o Case Prático</h3>
          <p className="text-xs text-text-secondary leading-relaxed">
            O objetivo do Case é simular os desafios reais que você enfrentará no dia a dia da equipe. Demonstre proatividade, vontade de aprender e espírito colaborativo com seus colegas e mentores.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 mt-2">
            <div className="rounded-xl border border-border/60 bg-surface-muted/40 p-3">
              <span className="text-xs font-bold text-text-primary block mb-1">📅 Cronograma</span>
              <p className="text-xs text-text-secondary">
                Consulte as datas de entrega e apresentações diretamente com os coordenadores da sua equipe.
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-surface-muted/40 p-3">
              <span className="text-xs font-bold text-text-primary block mb-1">💬 Dúvidas e Mentoria</span>
              <p className="text-xs text-text-secondary">
                Tire dúvidas nos canais oficiais de comunicação da sua equipe. A liderança está à disposição para apoiar!
              </p>
            </div>
          </div>
        </Card>

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
