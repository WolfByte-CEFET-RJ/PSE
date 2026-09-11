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
  case: null,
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

  useEffect(() => {
    if (!user?.id || !activePse) {
      setProgressData(null);
      setLoading(false);
      return;
    }

    const fetchProgress = async () => {
      try {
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
          const steps = buildStepsFromApplication(app);

          setProgressData({
            title: 'Seu Processo Seletivo',
            actionLabel: 'Abrir etapa atual',
            steps,
            nextActivity: null, // Será populado futuramente com dados de sessões agendadas
          });
        }
      } catch (err) {
        console.error('[HomePage] Erro ao buscar progresso:', err);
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

        <SegmentedFilter
          items={filterItems}
          activeItem={activeFilter}
          onChange={setActiveFilter}
        />

        <section className="grid gap-6">
          {loading ? (
            <p className="text-sm text-text-secondary animate-pulse text-center py-8">Carregando seu progresso...</p>
          ) : progressData ? (
            <CandidateProgressCard
              title={progressData.title}
              steps={progressData.steps}
              nextActivity={progressData.nextActivity}
              actionLabel={progressData.actionLabel}
            />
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
