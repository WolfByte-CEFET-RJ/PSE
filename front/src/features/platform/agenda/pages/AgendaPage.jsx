import { DashboardHeader } from '../../../../components/composed/DashboardHeader/DashboardHeader'
import { CalendarCard } from '../../../../components/composed/CalendarCard/CalendarCard'
import { EventCard } from '../../../../components/composed/EventCard/EventCard'
import { StatusCard } from '../../../../components/composed/StatusCard/StatusCard'
import { SegmentedFilter } from '../../../../components/ui/SegmentedFilter/SegmentedFilter'
import { BottomNavigation } from '../../../../components/ui/BottomNavigation/BottomNavigation'
import { navigationItems } from '../../home/mocks/home.data'
import { useState } from 'react'

const filterItems = [
  { label: 'Todos', value: 'all' },
  { label: 'PSE', value: 'pse' },
  { label: 'Reuniões', value: 'meetings' },
  { label: 'Treinamentos', value: 'trainings' },
]

const agendaItems = [
  {
    id: 1,
    type: 'PSE',
    title: 'Dinamica em grupo',
    date: '03 de junho as 14h',
    buttonText: 'Ver detalhes',
  },
  {
    id: 2,
    type: 'Reuniao',
    title: 'Alinhamento com avaliadores',
    date: '04 de junho as 19h',
    buttonText: 'Abrir evento',
  },
  {
    id: 3,
    type: 'Treinamento',
    title: 'Workshop de onboarding',
    date: '06 de junho as 09h',
    buttonText: 'Visualizar',
  },
]

export function AgendaPage() {
  const [activeFilter, setActiveFilter] = useState('all');

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
        <DashboardHeader title="Agenda" initials="RF" />

        <SegmentedFilter
          items={filterItems}
          activeItem={activeFilter}
          onChange={setActiveFilter}
        />

        <div className="grid gap-4 md:grid-cols-3">
          <StatusCard title="Hoje" status="primary">
            <p className="text-sm text-text-secondary">
              2 compromissos programados para o dia.
            </p>
          </StatusCard>

          <StatusCard title="Proximo evento" status="success">
            <p className="text-sm text-text-secondary">
              Dinamica em grupo hoje, as 14h.
            </p>
          </StatusCard>

          <StatusCard title="Semana" status="warning">
            <p className="text-sm text-text-secondary">
              5 eventos distribuidos entre PSE, reuniões e treinamentos.
            </p>
          </StatusCard>
          <StatusCard title="Semana" status="error">
            <p className="text-sm text-text-secondary">
              5 eventos distribuidos entre PSE, reuniões e treinamentos.
            </p>
          </StatusCard>
          <StatusCard title="Semana" status="info">
            <p className="text-sm text-text-secondary">
              5 eventos distribuidos entre PSE, reuniões e treinamentos.
            </p>
          </StatusCard>
        </div>

        <CalendarCard
          title="Visao rapida"
          subtitle="Resumo dos proximos compromissos"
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
                Reuniao de acompanhamento com avaliadores.
              </p>
            </div>

            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-sm font-semibold text-primary">Sexta</p>
              <p className="mt-1 text-sm text-text-secondary">
                Treinamento introdutorio para novos participantes.
              </p>
            </div>
          </div>
        </CalendarCard>

        <section className="grid gap-4 md:grid-cols-2">
          {agendaItems.map((item) => (
            <EventCard
              key={item.id}
              type={item.type}
              title={item.title}
              date={item.date}
              buttonText={item.buttonText}
            />
          ))}
        </section>
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  )
}