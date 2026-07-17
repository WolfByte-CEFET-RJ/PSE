import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { navigationItems } from "../../home/mocks/home.data"
import { NotificationCard } from "../../../../components/composed/NotificationCard/NotificationCard"
import { Button } from "../../../../components/ui/Button/Button"

export function NotificationsPage() {
    return (
        <main className="min-h-screen bg-background pb-28">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
                <DashboardHeader title="Notificações" initials="RF" />

                <div className="flex flex-col gap-6 mt-2">
                    {/* 
                        Exemplo 1: Visão do Administrador
                        Este card aparece quando o admin recebe um pedido pendente.
                    */}
                    <NotificationCard 
                        title="Pedido de Reagendamento"
                        description="O candidato João Silva solicitou a mudança da entrevista do dia 10/08 para o dia 12/08 às 14:00."
                        statusBadgeText="Pendente"
                        statusBadgeVariant="warning"
                        avatarInitials="JS"
                        actions={
                            <>
                                <Button variant="ghost" className="text-text-secondary hover:text-error">
                                    Recusar
                                </Button>
                                <Button variant="primary">
                                    Aprovar
                                </Button>
                            </>
                        }
                    />

                    {/* 
                        Exemplo 2: Visão do Trainee
                        Este card aparece no celular do Trainee quando o admin confirma.
                    */}
                    <NotificationCard 
                        title="Entrevista Remarcada"
                        description="Seu pedido foi aceito! Sua entrevista foi confirmada para o dia 12/08 às 14:00."
                        statusBadgeText="Confirmado"
                        statusBadgeVariant="success"
                        avatarInitials="✓"
                        actions={
                            <Button variant="secondary">
                                Ver detalhes na Agenda
                            </Button>
                        }
                    />
                </div>
            </div>
            <BottomNavigation items={navigationItems} />
        </main>
    )
}