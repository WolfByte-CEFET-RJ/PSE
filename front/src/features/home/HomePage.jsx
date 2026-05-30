import { useState } from 'react';
import { CalendarCard } from '../../components/composed/CalendarCard/CalendarCard';
import { CandidateProgressCard } from '../../components/composed/CandidateProgressCard/CandidateProgressCard';
import { DashboardHeader } from '../../components/composed/DashboardHeader/DashboardHeader';
import { EventCard } from '../../components/composed/EventCard/EventCard';
import { BottomNavigation } from '../../components/ui/BottomNavigation/BottomNavigation';
import { SegmentedFilter } from '../../components/ui/SegmentedFilter/SegmentedFilter';
import {
  candidateProgress,
  eventCards,
  filterItems,
  navigationItems,
} from './home.data';

export function HomePage() {
  const [activeFilter, setActiveFilter] = useState('all');
  const [activeNav, setActiveNav] = useState('home');

  return (
    <main className="min-h-screen bg-background pb-28">
      

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-8">
        <DashboardHeader
          title="Home"
          initials="RF"
        />

        <SegmentedFilter
        items={filterItems}
        activeItem={activeFilter}
        onChange={setActiveFilter}
      />

        <section className="grid gap-6">
          <CandidateProgressCard
            title={candidateProgress.title}
            steps={candidateProgress.steps}
            nextActivity={candidateProgress.nextActivity}
            actionLabel={candidateProgress.actionLabel}
          />

          <div className="grid gap-4 md:grid-cols-2">
            {eventCards.map((event) => (
              <EventCard
                key={event.title}
                type={event.type}
                title={event.title}
                date={event.date}
                buttonText={event.buttonText}
              />
            ))}
          </div>

          <CalendarCard
            title="Agenda rapida"
            subtitle="Resumo visual das proximas atividades"
          >
            <div className="grid gap-3">
              <div className="rounded-lg border border-border bg-background p-4">
                <p className="text-sm font-semibold text-primary">Segunda</p>
                <p className="mt-1 text-sm text-text-secondary">
                  Dinamica em grupo no periodo da tarde.
                </p>
              </div>

              <div className="rounded-lg border border-border bg-background p-4">
                <p className="text-sm font-semibold text-primary">Quarta</p>
                <p className="mt-1 text-sm text-text-secondary">
                  Feedback parcial da etapa anterior.
                </p>
              </div>

              <div className="rounded-lg border border-border bg-background p-4">
                <p className="text-sm font-semibold text-primary">Sexta</p>
                <p className="mt-1 text-sm text-text-secondary">
                  Atualizacao do progresso do processo seletivo.
                </p>
              </div>
            </div>
          </CalendarCard>
        </section>
      </div>

      <BottomNavigation
        items={navigationItems}
        activeItem={activeNav}
        onChange={setActiveNav}
      />
    </main>
  );
}