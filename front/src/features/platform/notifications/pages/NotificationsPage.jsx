import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { navigationItems } from "../../home/mocks/home.data"

export function NotificationsPage() {
    return (
        <main className="min-h-screen bg-background pb-28">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
                <DashboardHeader title="Notificações" initials="RF" />

                <h2>NotificationsPage</h2>
            </div>
            <BottomNavigation items={navigationItems} />
        </main>
    )
}