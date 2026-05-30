import { DashboardHeader } from '../../../components/composed/DashboardHeader/DashboardHeader'
import { Card } from '../../../components/ui/Card/Card'
import { BottomNavigation } from '../../../components/ui/BottomNavigation/BottomNavigation'
import { navigationItems } from '../../platform/home/mocks/home.data'

export function AdminPage() {
  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-8">
        <DashboardHeader title="Admin" initials="RF" />

        <Card>
          <h2 className="font-headline text-2xl font-bold text-text-primary">Area administrativa</h2>
          <p className="mt-2 text-text-secondary">
            Aqui voce podera gerenciar configuracoes, acessos e visoes operacionais do sistema.
          </p>
        </Card>
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  )
}
