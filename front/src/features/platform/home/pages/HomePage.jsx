import { useState, useEffect } from "react";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "../../../../app/services/firebase";
import { useAuth } from "../../../../app/auth/AuthContext";
import { CandidateProgressCard } from "../../../../components/composed/CandidateProgressCard/CandidateProgressCard";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { SegmentedFilter } from "../../../../components/ui/SegmentedFilter/SegmentedFilter";
import {
  filterItems,
  navigationItems,
} from "../../../../app/config/navigation";

// Mapeamento de etapas do PSE para steps do card
const ETAPAS_ORDER = ['inscricao', 'dinamica', 'entrevista', 'case'];
const ETAPAS_LABELS = {
  inscricao: 'Inscrição',
  dinamica: 'Dinâmica em grupo',
  entrevista: 'Entrevista',
  case: 'Case',
};
const ETAPAS_ROUTES = {
  inscricao: '/pse/inscricao',
  dinamica: '/dynamic',
  entrevista: '/interview',
  case: '/case',
};

function buildStepsFromApplication(app) {
  if (!app) return [];

  const currentIdx = ETAPAS_ORDER.indexOf(app.etapaAtual ?? 'inscricao');

  return ETAPAS_ORDER.map((etapa, i) => {
    let status = 'upcoming';
    let result = null;

    if (i < currentIdx) {
      status = 'completed';
      result = 'aprovado';
    } else if (i === currentIdx) {
      status = 'current';
      result = app.status === 'aprovado' ? 'aprovado' : 'em_avaliacao';
    }

    return {
      id: etapa,
      title: ETAPAS_LABELS[etapa],
      description: status === 'completed'
        ? 'Etapa concluída.'
        : status === 'current'
          ? 'Etapa em andamento.'
          : 'Aguardando liberação.',
      status,
      route: ETAPAS_ROUTES[etapa],
      result,
    };
  });
}

export function HomePage() {
  const { user, activePse } = useAuth();
  const [activeFilter, setActiveFilter] = useState("all");
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [needsEnrollment, setNeedsEnrollment] = useState(false);
  const [latestApp, setLatestApp] = useState(null);

  useEffect(() => {
    const fetchLatestApp = async () => {
      try {
        const { query, collection, where, getDocs } = await import('firebase/firestore');
        const appsQ = query(collection(db, 'applications'), where('userId', '==', user.id));
        const appsSnap = await getDocs(appsQ);
        if (!appsSnap.empty) {
          const allApps = appsSnap.docs.map(d => d.data());
          // Ordena pela data de inscrição (mais recente primeiro)
          allApps.sort((a, b) => {
            if (a.inscritoEm && b.inscritoEm) {
              return b.inscritoEm.toMillis() - a.inscritoEm.toMillis();
            }
            return b.edition.localeCompare(a.edition);
          });
          setLatestApp(allApps[0]);
        }
      } catch (err) {
        // console.error('[HomePage] Erro ao buscar última inscrição:', err);
      } finally {
        setLoading(false);
      }
    };

    if (!user?.id) {
      setLoading(false);
      return;
    }

    if (!activePse) {
      setProgressData(null);
      fetchLatestApp();
      return;
    }

    const fetchProgress = async () => {
      try {
        if (user.role === 'admin' || user.role === 'gestor') {
          // Admin/Gestor "Passe Vip": simula uma inscrição que está sempre na etapa ativa do PSE
          // Gestores gerenciam o PSE, não participam dele como candidatos
          const steps = buildStepsFromApplication({
            etapaAtual: activePse.activeStageId,
            status: 'aprovado' // garante que a etapa atual esteja liberada para clique
          });

          setProgressData({
            title: user.role === 'admin' ? 'Visão Admin: PSE Ativo' : 'Visão Gestão: PSE Ativo',
            actionLabel: 'Visualizar etapa',
            steps,
            nextActivity: null,
          });
          setLoading(false);
          return;
        }

        if (user.role === 'membro') {
          // Membros não precisam se inscrever no PSE
          setNeedsEnrollment(false);
          setLoading(false);
          return;
        }

        // Buscar inscrição do usuário na edição atual (dinâmica do banco)
        const appsQ = query(
          collection(db, 'applications'),
          where('userId', '==', user.id),
          where('edition', '==', activePse.edition)
        );
        const appsSnap = await getDocs(appsQ);

        if (!appsSnap.empty) {
          const appDoc = appsSnap.docs[0];
          const app = appDoc.data();
          setLatestApp({ id: appDoc.id, ...app });

          // DIDÁTICO: O encerramento oficial só ocorre quando user.pseStatus foi consolidado na virada de etapa
          if (user?.pseStatus === 'reprovado' || user?.pseStatus === 'desistiu') {
            setProgressData(null);
            setNeedsEnrollment(false);
            setLoading(false);
            return;
          }

          const steps = buildStepsFromApplication(app);

          setProgressData({
            title: 'Seu Processo Seletivo',
            actionLabel: 'Abrir etapa atual',
            steps,
            nextActivity: null, // Será populado futuramente com dados de sessões agendadas
          });
          setNeedsEnrollment(false);
        } else {
          // O usuário tem conta, mas NÃO tem aplicação para a edição atual. Ele precisa se re-inscrever!
          setProgressData(null);
          setNeedsEnrollment(true);
        }
      } catch (err) {
        // console.error('[HomePage] Erro ao buscar progresso:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProgress();
  }, [user?.id, activePse]);



  const initials = (user?.nome ?? 'U')
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
        <DashboardHeader title="Home" initials={initials} />

        {activePse && (
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between shadow-xs mt-1 mb-2">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🎓</span>
              <div>
                <h2 className="text-sm font-bold text-text-primary">{activePse.nome ?? "Processo Seletivo"}</h2>
                <span className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">Edição {activePse.edition}</span>
              </div>
            </div>
          </div>
        )}

        {/* DIDÁTICO: Oculta os filtros (Todos | PSE | Agenda) caso o trainee já esteja reprovado/desistente */}
        {!(user?.pseStatus === 'reprovado' || user?.pseStatus === 'desistiu') && (
          <SegmentedFilter
            items={filterItems}
            activeItem={activeFilter}
            onChange={setActiveFilter}
          />
        )}

        <section className="grid gap-6">
          {loading ? (
            <p className="text-sm text-text-secondary animate-pulse text-center py-8">Carregando seu progresso...</p>
          ) : (user?.pseStatus === 'reprovado' || user?.pseStatus === 'desistiu') ? (
            <div className="rounded-2xl border border-warning/30 bg-warning-light/20 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
              <span className="text-5xl mt-2">
                {user?.pseStatus === 'desistiu' ? '👋' : '💪'}
              </span>
              <div>
                <h3 className="text-2xl font-bold text-text-primary mt-1">
                  {user?.pseStatus === 'desistiu'
                    ? 'Desistência Registrada'
                    : 'Não foi dessa vez!'}
                </h3>
                <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                  {user?.pseStatus === 'desistiu'
                    ? 'Sua desistência desta edição do Processo Seletivo foi registrada com sucesso. Esperamos contar com sua participação no próximo edital!'
                    : 'Você não avançou nesta etapa do PSE. Mas a sua jornada não acaba aqui, fique de olho no próximo edital e tente novamente!'}
                </p>
              </div>
            </div>
          ) : (user?.role === 'admin' || user?.role === 'gestor') && !activePse ? (
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
              <span className="text-5xl mt-2">📊</span>
              <div>
                <h3 className="text-2xl font-bold text-text-primary mt-1">Painel de Gestão</h3>
                <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                  Não há nenhum Processo Seletivo ativo no momento. Acesse a aba Admin para gerenciar as edições e configurações.
                </p>
              </div>
            </div>

          ) : user?.role === 'membro' ? (
            <div className="rounded-2xl border border-success/30 bg-success-light/20 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
              <span className="text-5xl animate-bounce mt-2">🐺</span>
              <div>
                <h3 className="text-2xl font-bold text-text-primary mt-1">Olá, Membro(a)!</h3>
                <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                  Bem-vindo de volta ao portal. Como membro ativo, você não precisa se inscrever no Processo Seletivo.
                  Fique de olho nas suas responsabilidades internas!
                </p>
              </div>
            </div>
          ) : progressData ? (
            <CandidateProgressCard
              title={progressData.title}
              steps={progressData.steps}
              nextActivity={progressData.nextActivity}
              actionLabel={progressData.actionLabel}
            />
          ) : needsEnrollment ? (
            <div className="rounded-2xl border border-warning/30 bg-warning-light/20 p-8 text-center flex flex-col items-center gap-3">
              <span className="text-4xl">👋</span>
              <div>
                <h3 className="text-lg font-bold text-text-primary">Bem-vindo(a) de volta!</h3>
                <p className="text-xs text-text-secondary mt-1 max-w-md mx-auto">
                  Vimos que você já tem conta na plataforma, mas ainda não está inscrito(a) no <strong>{activePse?.nome}</strong>.
                  <br /><br />
                  Clique no botão acima para se inscrever e começar sua jornada!
                </p>
              </div>
            </div>
          ) : latestApp ? (
            <div className="flex flex-col gap-4">
              {latestApp.status === 'aprovado' && latestApp.etapaAtual === 'case' ? (
                <div className="rounded-2xl border border-success/30 bg-success-light/20 p-8 text-center flex flex-col items-center gap-3 shadow-sm">
                  <span className="text-5xl animate-bounce mt-2">🎉</span>
                  <div>
                    <span className="text-[10px] font-bold text-success uppercase tracking-wider">Edição {latestApp.edition}</span>
                    <h3 className="text-2xl font-bold text-text-primary mt-1">Parabéns, você foi Aprovado(a)!</h3>
                    <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
                      Foi uma jornada incrível e você mandou muito bem! Em breve, a diretoria entrará em contato com os próximos passos para a sua integração oficial como Membro.
                    </p>
                  </div>
                </div>
              ) : latestApp.status === 'reprovado' ? (
                <div className="rounded-2xl border border-border/80 bg-surface-muted p-8 text-center flex flex-col items-center gap-3 shadow-xs">
                  <span className="text-4xl opacity-80">🌱</span>
                  <div>
                    <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">Edição {latestApp.edition}</span>
                    <h3 className="text-lg font-bold text-text-primary mt-1">Não foi dessa vez, mas continue tentando!</h3>
                    <p className="text-xs text-text-secondary mt-2 max-w-md mx-auto">
                      Infelizmente você não avançou para a próxima etapa nesta edição. O processo é concorrido, mas a sua experiência não acaba aqui. Fique de olho no próximo edital!
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-border bg-white p-6 text-center">
                  <p className="text-sm font-semibold text-text-primary">O processo seletivo (Edição {latestApp.edition}) foi encerrado.</p>
                  <p className="text-xs text-text-secondary mt-1">Sua avaliação não foi concluída antes do fechamento.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-white p-6 text-center">
              <p className="text-sm font-semibold text-text-primary">Nenhum processo seletivo ativo.</p>
              <p className="text-xs text-text-secondary mt-1">Quando houver um PSE em andamento, seu progresso aparecerá aqui.</p>
            </div>
          )}
        </section>
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
