import { useState } from "react";
import { CalendarCard } from "../../../../components/composed/CalendarCard/CalendarCard";
import { CandidateProgressCard } from "../../../../components/composed/CandidateProgressCard/CandidateProgressCard";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { EventCard } from "../../../../components/composed/EventCard/EventCard";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { SegmentedFilter } from "../../../../components/ui/SegmentedFilter/SegmentedFilter";
import {
  candidateProgress,
  eventCards,
  filterItems,
  navigationItems,
} from "../mocks/home.data";

export function HomePage() {
  const [activeFilter, setActiveFilter] = useState("all");

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
        <DashboardHeader title="Home" initials="RF" />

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




        </section>
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
