import { AnalyticsPanel } from '../../../../components/composed/AnalyticsPanel/AnalyticsPanel';
import { CalendarCard } from '../../../../components/composed/CalendarCard/CalendarCard';
import { CandidateCard } from '../../../../components/composed/CandidateCard/CandidateCard';
import { CandidateProgressCard } from '../../../../components/composed/CandidateProgressCard/CandidateProgressCard';
import { DashboardHeader } from '../../../../components/composed/DashboardHeader/DashboardHeader';
import { DynamicGroupCard } from '../../../../components/composed/DynamicGroupCard/DynamicGroupCard';
import { EmptyState } from '../../../../components/composed/EmptyState/EmptyState';
import { EventCard } from '../../../../components/composed/EventCard/EventCard';
import { MetricsCard } from '../../../../components/composed/MetricsCard/MetricsCard';
import { StatusCard } from '../../../../components/composed/StatusCard/StatusCard';
import { Timeline } from '../../../../components/composed/Timeline/Timeline';
import { UserCard } from '../../../../components/composed/UserCard/UserCard';
import { BottomNavigation } from '../../../../components/ui/BottomNavigation/BottomNavigation';
import { SegmentedFilter } from '../../../../components/ui/SegmentedFilter/SegmentedFilter';
import { candidateProgressMock } from '../../../trainee/home/mocks/candidateProgress.mock';

export function DynamicDashboard() {
  const metrics = [
    { label: 'Participantes', value: '24' },
    { label: 'Grupos', value: '6' },
    { label: 'Presenca', value: '92%' },
    { label: 'Salas ativas', value: '3' },
  ];

  const analyticsMetrics = [
    { label: 'Check-ins', value: '18' },
    { label: 'Entrevistas hoje', value: '5' },
    { label: 'Pendencias', value: '2' },
  ];

  const timelineItems = [
    {
      time: '08:30',
      title: 'Recepcao dos candidatos',
      description: 'Conferencia de presenca e direcionamento para as salas.',
    },
    {
      time: '10:00',
      title: 'Dinamica tecnica',
      description: 'Atividade em grupo com avaliadores de produto e engenharia.',
    },
    {
      time: '14:00',
      title: 'Feedback interno',
      description: 'Consolidacao das notas e proximos encaminhamentos.',
    },
  ];

  const filterItems = [
    { label: 'FollowUp', value: 'follow-up' },
    { label: 'PSE', value: 'pse' },
    { label: 'Reunioes', value: 'meetings' },
  ];

  const navigationItems = [
    {
      label: 'Home',
      value: 'home',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 10.5 12 3l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.25 9.75V21h13.5V9.75" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9.75 21v-6h4.5v6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      label: 'evento',
      value: 'event',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="4" y="5" width="16" height="15" rx="2" />
          <path d="M8 3v4M16 3v4M4 10h16" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      label: 'Admin',
      value: 'admin',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="9" cy="9" r="3" />
          <path d="M3.5 18a5.5 5.5 0 0 1 11 0" strokeLinecap="round" />
          <path d="M16 8h5M18.5 5.5v5" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      label: 'Notificacoes',
      value: 'notifications',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 4a4 4 0 0 1 4 4v2.5c0 .9.3 1.7.9 2.4l1.1 1.3H6l1.1-1.3c.6-.7.9-1.5.9-2.4V8a4 4 0 0 1 4-4Z" />
          <path d="M10 18a2 2 0 0 0 4 0" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      label: 'Perfil',
      value: 'profile',
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" strokeLinecap="round" />
          <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
        </svg>
      ),
    },
  ];

  const composedLabelClassName =
    'mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-text-secondary';

  return (
    <main className="min-h-screen bg-background px-4 py-8 md:px-8">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary">
            Showcase
          </p>
          <h1 className="mt-2 font-headline text-[40px] font-bold leading-[1.1] text-text-primary">
            Pagina de Testes
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-text-secondary">
            Pagina demonstrativa para reproduzir componentes e experimentos visuais
            do design system em uma unica tela.
          </p>
        </div>

        <section>
          <p className={composedLabelClassName}>DashboardHeader</p>
          <DashboardHeader
            title="Dinamica em Grupo"
            subtitle="Gerencie grupos, participantes e etapas do processo seletivo"
            initials="RF"
          />
        </section>

        <section className="grid gap-4">
          <div>
            <h2 className="font-headline text-[28px] font-bold text-text-primary">
              Metricas principais
            </h2>
            <p className="mt-2 text-text-secondary">
              Exemplo de leitura rapida para indicadores do dashboard.
            </p>
          </div>

          <div>
            <p className={composedLabelClassName}>MetricsCard</p>
            <MetricsCard metrics={metrics} />
          </div>
        </section>

        <section className="grid gap-6">
          <div>
            <h2 className="font-headline text-[28px] font-bold text-text-primary">
              Navegacao e filtros
            </h2>
            <p className="mt-2 text-text-secondary">
              Base inicial so de estilizacao, inspirada no rascunho que voce enviou.
            </p>
          </div>

          <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className={composedLabelClassName}>SegmentedFilter</p>
              <div className="rounded-[32px] bg-surface-muted p-6 shadow-sm ring-1 ring-white">
                <SegmentedFilter items={filterItems} activeItem="pse" />
              </div>
            </div>

            <div>
              <p className={composedLabelClassName}>BottomNavigation</p>
              <div className="relative min-h-[180px] overflow-hidden rounded-[32px] bg-surface-muted p-6 shadow-sm ring-1 ring-white">
                <div className="absolute inset-x-6 bottom-6">
                  <BottomNavigation
                    items={navigationItems}
                    activeItem="home"
                    className="static left-auto right-auto bottom-auto"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-4">
          <div>
            <h2 className="font-headline text-[28px] font-bold text-text-primary">
              Jornada do candidato
            </h2>
            <p className="mt-2 text-text-secondary">
              Exemplo de componente principal para a Home do trainee, com foco em
              progresso, proxima acao e navegacao do workflow.
            </p>
          </div>

          <div className="mx-auto w-full max-w-xl">
            <p className={composedLabelClassName}>CandidateProgressCard</p>
            <CandidateProgressCard
              title={candidateProgressMock.title}
              steps={candidateProgressMock.steps}
              nextActivity={candidateProgressMock.nextActivity}
              actionLabel={candidateProgressMock.actionLabel}
            />
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div>
            <p className={composedLabelClassName}>EventCard</p>
            <EventCard
              type="PSE"
              title="Grupo A"
              date="Hoje as 14h"
              buttonText="Abrir grupo"
            />
          </div>

          <div>
            <p className={composedLabelClassName}>EventCard</p>
            <EventCard
              type="Entrevista"
              title="Entrevista tecnica"
              date="Amanha as 10h"
              buttonText="Visualizar"
            />
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div>
            <p className={composedLabelClassName}>StatusCard</p>
            <StatusCard title="Status da sala 01" status="success">
              <p className="text-sm leading-relaxed text-text-secondary">
                A dinamica comecou no horario previsto e todos os avaliadores ja
                registraram a presenca.
              </p>
            </StatusCard>
          </div>

          <div>
            <p className={composedLabelClassName}>StatusCard</p>
            <StatusCard title="Status da sala 02" status="pending">
              <p className="text-sm leading-relaxed text-text-secondary">
                Aguardando chegada de dois candidatos antes de iniciar a atividade.
              </p>
            </StatusCard>
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <div>
            <p className={composedLabelClassName}>Timeline</p>
            <Timeline title="Cronograma do dia" items={timelineItems} />
          </div>

          <div>
            <p className={composedLabelClassName}>CalendarCard</p>
            <CalendarCard
              title="Calendario da semana"
              subtitle="Resumo rapido das proximas entregas"
            >
              <div className="grid gap-3">
                <div className="rounded-lg border border-border bg-background p-4">
                  <p className="text-sm font-semibold text-primary">Segunda</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    Entrevistas individuais a partir das 09h.
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background p-4">
                  <p className="text-sm font-semibold text-primary">Quarta</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    Consolidacao de feedbacks com liderancas.
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background p-4">
                  <p className="text-sm font-semibold text-primary">Sexta</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    Publicacao dos avancos para a proxima etapa.
                  </p>
                </div>
              </div>
            </CalendarCard>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          <div>
            <p className={composedLabelClassName}>UserCard</p>
            <UserCard
              name="Rafael Ferreira"
              role="Coordenador do processo"
              status="Online"
              initials="RF"
            />
          </div>

          <div>
            <p className={composedLabelClassName}>CandidateCard</p>
            <CandidateCard
              name="Camila Santos"
              role="Candidata para Produto"
              status="Em avaliacao"
              actionLabel="Abrir perfil"
            />
          </div>

          <div>
            <p className={composedLabelClassName}>DynamicGroupCard</p>
            <DynamicGroupCard
              groupName="Grupo B"
              membersCount={5}
              status="open"
              actionLabel="Visualizar dinamica"
            />
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className={composedLabelClassName}>AnalyticsPanel</p>
            <AnalyticsPanel
              title="Indicadores operacionais"
              description="Exemplo de painel composto para acompanhamento da execucao."
              metrics={analyticsMetrics}
            />
          </div>

          <div>
            <p className={composedLabelClassName}>EmptyState</p>
            <EmptyState
              title="Nenhum conflito encontrado"
              description="As alocacoes de sala e horarios estao consistentes para o restante do dia."
            />
          </div>
        </section>
      </div>
    </main>
  );
}
