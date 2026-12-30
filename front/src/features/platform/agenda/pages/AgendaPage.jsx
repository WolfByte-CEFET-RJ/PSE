import { useEffect, useState } from "react";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { CalendarCard } from "../../../../components/composed/CalendarCard/CalendarCard";
import { EventCard } from "../../../../components/composed/EventCard/EventCard";
import { StatusCard } from "../../../../components/composed/StatusCard/StatusCard";
import { FloatingActionButton } from "../../../../components/ui/FloatingButton/FloatingActionButton";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";
import { SegmentedFilter } from "../../../../components/ui/SegmentedFilter/SegmentedFilter";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { AgendaTrainingModal } from "../components/AgendaTrainingModal";
import { EventDetailsModal } from "../components/EventDetailsModal";
import { navigationItems } from "../../../../app/config/navigation";
import { Can } from "../../../../app/auth/Can";
import { useAuth } from "../../../../app/auth/AuthContext";
import { ROLES } from "../../../../app/auth/roles";
import { normalizeTeamRoot } from "../../../../app/services/cargosService";
import { PERMISSIONS } from "../../../../app/auth/permissions";
import { getTrainings } from "../../../../app/services/trainingService";
import { getAgendaEvents, createAgendaEvent, updateAgendaEvent } from "../../../../app/services/agendaService";

const filterItems = [
  { label: "Todos", value: "all" },
  { label: "PSE", value: "pse" },
  { label: "Reuniões", value: "meetings" },
  { label: "Treinamentos", value: "trainings" },
];

const weekDays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const monthFormatter = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
});

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getMonthDays(date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const leadingEmptyDays = firstDay.getDay();
  const totalDays = lastDay.getDate();

  return [
    ...Array.from({ length: leadingEmptyDays }, (_, index) => ({
      id: `empty-start-${index}`,
      isEmpty: true,
    })),
    ...Array.from({ length: totalDays }, (_, index) => {
      const day = index + 1;
      const dayDate = new Date(year, month, day);

      return {
        id: formatDateKey(dayDate),
        day,
        dateKey: formatDateKey(dayDate),
      };
    }),
  ];
}

function ListIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M8 6h11M8 12h11M8 18h11" strokeLinecap="round" />
      <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeLinecap="round" />
    </svg>
  );
}

function CalendarViewIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" strokeLinecap="round" />
    </svg>
  );
}

function AgendaViewToggle({ viewMode, onChange }) {
  return (
    <div className="flex shrink-0 items-center gap-2 rounded-full bg-surface p-1 shadow-xs ring-1 ring-border/70">
      <IconButton
        aria-label="Visualizar em lista"
        title="Visualizar em lista"
        variant={viewMode === "list" ? "secondary" : "ghost"}
        onClick={() => onChange("list")}
        className="h-10 w-10"
      >
        <ListIcon />
      </IconButton>

      <IconButton
        aria-label="Visualizar calendário mensal"
        title="Visualizar calendário mensal"
        variant={viewMode === "calendar" ? "secondary" : "ghost"}
        onClick={() => onChange("calendar")}
        className="h-10 w-10"
      >
        <CalendarViewIcon />
      </IconButton>
    </div>
  );
}

function AgendaSummaryGrid({ items }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {items.map((item, index) => (
        <StatusCard
          key={`${item.title}-${item.status}-${index}`}
          title={item.title}
          status={item.status}
          badgeText={item.badgeText}
        >
          <p className="text-sm text-text-secondary">{item.description}</p>
        </StatusCard>
      ))}
    </div>
  );
}

function AgendaQuickList({ items, onSelectItem }) {
  return (
    <CalendarCard
      title="Visão rápida"
      subtitle="Resumo dos próximos compromissos"
    >
      <div className="grid gap-3">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectItem(item)}
            className="rounded-lg border border-border bg-background p-4 text-left transition-all duration-200 hover:-translate-y-[1px] hover:border-primary/40 hover:bg-primary-light/30"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-primary">{item.title}</p>
                <p className="mt-1 text-sm text-text-secondary">{item.date}</p>
              </div>
              <span className="rounded-full bg-primary-light px-3 py-1 text-xs font-bold text-primary">
                {item.type}
              </span>
            </div>
          </button>
        ))}
      </div>
    </CalendarCard>
  );
}

function AgendaEventsSection({
  items,
  onOpenEvent,
  emptyStateTitle = "Nenhum evento encontrado",
  emptyStateSubtitle = "Ajuste os filtros para visualizar outros compromissos.",
  emptyStateClassName = "",
}) {
  return (
    <section className="grid gap-4 md:grid-cols-2">
      {items.length > 0 ? (
        items.map((item) => (
          <div
            key={item.id}
            onClick={() => onOpenEvent?.(item)}
            className="cursor-pointer transition-transform duration-200 hover:-translate-y-1"
          >
            <EventCard
              type={item.type}
              title={item.title}
              date={item.date}
              buttonText={item.buttonText ?? "Ver detalhes"}
            />
          </div>
        ))
      ) : (
        <CalendarCard
          title={emptyStateTitle}
          subtitle={emptyStateSubtitle}
          className={emptyStateClassName}
        />
      )}
    </section>
  );
}

function AgendaMonthCalendar({
  currentMonth,
  eventsByDate,
  monthDays,
  selectedDateKey,
  onPreviousMonth,
  onNextMonth,
  onSelectDate,
}) {
  return (
    <CalendarCard
      title="Calendário mensal"
      subtitle="Dias destacados possuem eventos na agenda"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <IconButton
          aria-label="Mês anterior"
          title="Mês anterior"
          variant="secondary"
          onClick={onPreviousMonth}
          className="h-10 w-10"
        >
          <span className="text-xl leading-none">{"<"}</span>
        </IconButton>

        <h3 className="text-center font-headline text-lg font-bold capitalize text-text-primary">
          {monthFormatter.format(currentMonth)}
        </h3>

        <IconButton
          aria-label="Próximo mês"
          title="Próximo mês"
          variant="secondary"
          onClick={onNextMonth}
          className="h-10 w-10"
        >
          <span className="text-xl leading-none">{">"}</span>
        </IconButton>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold uppercase text-text-secondary sm:gap-2">
        {weekDays.map((day) => (
          <div key={day} className="py-2">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {monthDays.map((day) => {
          if (day.isEmpty) {
            return <div key={day.id} className="aspect-square rounded-lg" />;
          }

          const dayEvents = eventsByDate[day.dateKey] ?? [];
          const hasEvents = dayEvents.length > 0;
          const isSelected = selectedDateKey === day.dateKey;

          return (
            <button
              key={day.id}
              type="button"
              disabled={!hasEvents}
              onClick={() => onSelectDate(day.dateKey)}
              className={`
                relative
                flex
                aspect-square
                min-h-[42px]
                flex-col
                items-center
                justify-center
                rounded-lg
                border
                text-sm
                font-bold
                transition-all
                duration-200
                ${
                  hasEvents
                    ? "border-primary/30 bg-primary-light text-primary hover:-translate-y-[1px] hover:border-primary"
                    : "border-border bg-background text-text-secondary"
                }
                ${isSelected ? "ring-2 ring-primary ring-offset-2 ring-offset-surface" : ""}
                disabled:cursor-default
              `}
            >
              <span>{day.day}</span>
              {hasEvents ? (
                <span className="mt-1 flex gap-1">
                  {dayEvents.slice(0, 3).map((event) => (
                    <span
                      key={event.id}
                      className="h-1.5 w-1.5 rounded-full bg-primary"
                    />
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </CalendarCard>
  );
}

export function AgendaPage() {
  const { user, currentRole } = useAuth();
  const [agendaItems, setAgendaItems] = useState([]);
  const [activeFilter, setActiveFilter] = useState("all");
  const [viewMode, setViewMode] = useState("list");
  
  // Modais de Controle
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventToEdit, setEventToEdit] = useState(null);
  const [isTrainingModalOpen, setIsTrainingModalOpen] = useState(false);
  const [trainingOptions, setTrainingOptions] = useState([]);
  
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState("");

  const userTeamRoots = Array.from(
    new Set(
      [
        ...(Array.isArray(user?.teams) ? user.teams.map((t) => normalizeTeamRoot(t)) : []),
        ...(Array.isArray(user?.cargosAtivos) ? user.cargosAtivos.map((c) => normalizeTeamRoot(c?.equipe)) : []),
      ].filter(Boolean)
    )
  );

  const filteredAgendaItems = agendaItems.filter((item) => {
    const matchesCategory = activeFilter === "all" || item.category === activeFilter;
    if (!matchesCategory) return false;

    // Eventos vinculados a uma equipe específica (ex: entrevistas da WolfByte/WolfBotz)
    // aparecem apenas para membros dessa equipe (Admin enxerga todas).
    if (currentRole === ROLES.ADMIN || !item.team) return true;
    const itemRoot = normalizeTeamRoot(item.team);
    return userTeamRoots.includes(itemRoot);
  });

  const eventsByDate = filteredAgendaItems.reduce((acc, item) => {
    acc[item.dateKey] = [...(acc[item.dateKey] ?? []), item];
    return acc;
  }, {});

  const selectedDayEvents = eventsByDate[selectedDateKey] ?? [];
  const monthDays = getMonthDays(currentMonth);

  async function loadTrainingOptions() {
    try {
      const trainings = await getTrainings();
      setTrainingOptions(trainings.map((training) => ({ value: training.id, label: training.title })));
    } catch (error) {
      // console.error("Não foi possível carregar as capacitações.", error);
      setTrainingOptions([]);
    }
  }

  async function loadAgendaEvents() {
    try {
      const events = await getAgendaEvents();
      // Sort by dateKey and startTime
      const sortedEvents = events.sort((a, b) => {
        if (a.dateKey === b.dateKey) {
          return (a.startTime || "").localeCompare(b.startTime || "");
        }
        return a.dateKey.localeCompare(b.dateKey);
      });
      setAgendaItems(sortedEvents);
      if (sortedEvents.length > 0) {
        setSelectedDateKey(sortedEvents[0].dateKey);
      }
    } catch (error) {
      // console.error("Erro ao buscar agenda:", error);
    }
  }

  useEffect(() => {
    loadTrainingOptions();
    loadAgendaEvents();
  }, []);

  function handlePreviousMonth() {
    setCurrentMonth(
      (date) => new Date(date.getFullYear(), date.getMonth() - 1, 1),
    );
  }

  function handleNextMonth() {
    setCurrentMonth(
      (date) => new Date(date.getFullYear(), date.getMonth() + 1, 1),
    );
  }

  function handleSelectQuickItem(item) {
    setSelectedEvent(item);
  }

  function handleAddEvent() {
    loadTrainingOptions();
    setEventToEdit(null);
    setIsTrainingModalOpen(true);
  }

  function handleOpenEditEvent(evt) {
    setEventToEdit(evt);
    setIsTrainingModalOpen(true);
  }

  function handleCloseTrainingModal() {
    setIsTrainingModalOpen(false);
    setEventToEdit(null);
  }

  async function handleSubmitTraining(payload) {
    if (eventToEdit) {
      // Atualiza evento existente
      const updatedData = {
        title: payload.trainingName || "Evento sem nome",
        trainingId: payload.trainingId || null,
        dateKey: payload.date || null,
        date: payload.date ? `Dia ${payload.date.split("-").reverse().join("/")} às ${payload.startTime || "14h"}` : eventToEdit.date,
        startTime: payload.startTime || null,
        endTime: payload.endTime || null,
        modality: payload.trainingType || null,
        room: payload.room || null,
        meetingLink: payload.meetingLink || null,
        videoLink: payload.videoLink || null,
        instructors: payload.instructors || [],
      };
      
      try {
        await updateAgendaEvent(eventToEdit.id, updatedData);
        setAgendaItems((prev) =>
          prev.map((item) => (item.id === eventToEdit.id ? { ...item, ...updatedData } : item))
        );
      } catch (err) {
        // console.error("Erro ao atualizar evento", err);
      }
    } else {
      // Cria novo evento
      const newEventData = {
        category: payload.trainingType === "recorded" ? "trainings" : "trainings",
        type: payload.trainingType === "online" ? "Reunião Online" : "Treinamento",
        title: payload.trainingName || "Evento sem nome",
        trainingId: payload.trainingId || null,
        date: payload.date ? `Dia ${payload.date.split("-").reverse().join("/")} às ${payload.startTime || "14h"}` : "Data a definir",
        dateKey: payload.date || new Date().toISOString().split("T")[0],
        startTime: payload.startTime || null,
        endTime: payload.endTime || null,
        modality: payload.trainingType || null,
        room: payload.room || null,
        meetingLink: payload.meetingLink || null,
        videoLink: payload.videoLink || null,
        instructors: payload.instructors || [],
        buttonText: "Ver detalhes",
      };
      
      try {
        const created = await createAgendaEvent(newEventData);
        setAgendaItems((prev) => [...prev, created]);
      } catch (err) {
        // console.error("Erro ao criar evento", err);
      }
    }
    setIsTrainingModalOpen(false);
    setEventToEdit(null);
  }

  // Gera dados resumidos
  const todayStr = new Date().toISOString().split("T")[0];
  const todayEvents = agendaItems.filter(e => e.dateKey === todayStr);
  const nextEvent = agendaItems.find(e => e.dateKey >= todayStr);
  
  const summaryItems = [
    {
      title: "Hoje",
      status: "primary",
      badgeText: `${todayEvents.length} Agendados`,
      description: `${todayEvents.length} compromissos programados para o dia.`,
    },
    {
      title: "Próximo evento",
      status: "success",
      badgeText: nextEvent ? `Próximo às ${nextEvent.startTime || "??h"}` : "Nenhum",
      description: nextEvent ? `${nextEvent.title}, às ${nextEvent.startTime || "??h"}.` : "Nenhum compromisso marcado.",
    },
    {
      title: "Geral",
      status: "warning",
      badgeText: `${agendaItems.length} Cadastrados`,
      description: `${agendaItems.length} eventos distribuídos na base.`,
    },
  ];

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Agenda" initials="RF" />
          </div>
        </div>

        <SegmentedFilter
          items={filterItems}
          activeItem={activeFilter}
          onChange={setActiveFilter}
        />

        <AgendaSummaryGrid items={summaryItems} />

        <div className="flex justify-end">
          <AgendaViewToggle viewMode={viewMode} onChange={setViewMode} />
        </div>

        {viewMode === "list" ? (
          <>
            <AgendaQuickList
              items={filteredAgendaItems}
              onSelectItem={handleSelectQuickItem}
            />

            <AgendaEventsSection
              items={filteredAgendaItems}
              onOpenEvent={setSelectedEvent}
            />
          </>
        ) : (
          <>
            <AgendaMonthCalendar
              currentMonth={currentMonth}
              eventsByDate={eventsByDate}
              monthDays={monthDays}
              selectedDateKey={selectedDateKey}
              onPreviousMonth={handlePreviousMonth}
              onNextMonth={handleNextMonth}
              onSelectDate={setSelectedDateKey}
            />

            <AgendaEventsSection
              items={selectedDayEvents}
              onOpenEvent={setSelectedEvent}
              emptyStateTitle="Nenhum evento selecionado"
              emptyStateSubtitle="Toque em um dia destacado para ver os compromissos"
              emptyStateClassName="md:col-span-2"
            />
          </>
        )}
      </div>

      <Can permission={PERMISSIONS.MANAGE_INTERVIEW}>
        <FloatingActionButton
          onClick={handleAddEvent}
          className="right-6 bottom-28"
        />
      </Can>

      <EventDetailsModal
        open={!!selectedEvent}
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onEdit={handleOpenEditEvent}
      />

      <AgendaTrainingModal
        open={isTrainingModalOpen}
        eventToEdit={eventToEdit}
        trainingOptions={trainingOptions}
        onClose={handleCloseTrainingModal}
        onSubmit={handleSubmitTraining}
      />

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
