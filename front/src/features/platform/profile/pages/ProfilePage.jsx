import { useNavigate } from "react-router-dom"
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { Card } from "../../../../components/ui/Card/Card"
import { Button } from "../../../../components/ui/Button/Button"
import { navigationItems } from "../../home/mocks/home.data"
import { useAuth } from "../../../../app/auth/AuthContext"
import { ROLES } from "../../../../app/auth/roles"
import { ProfileIcon } from "../../../../components/icons/icons" //Exemplo de icone
import { MetricsCard } from "../../../../components/composed/MetricsCard/MetricsCard"
import { AnalyticsPanel } from "../../../../components/composed/AnalyticsPanel/AnalyticsPanel"

export const ProfilePage = () => {
  const navigate = useNavigate();
  const { currentRole, switchRole } = useAuth();

  const analyticsMetrics = [
    { label: 'Check-ins realizados', value: '10' },
    { label: 'Presenças confirmadas', value: '5' },
    { label: 'Entrevistas realizadas', value: '1' }
  ];
  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
        <DashboardHeader title="Perfil" initials="RF" />

        <Card className="py-10 flex justify-center flex-col gap-10">
          <div className="flex items-center w-full gap-2 flex-col">
            <div className="flex justify-center items-center rounded-full bg-blue-200 w-32 aspect-square">
              <ProfileIcon />
            </div>
            <div className="flex flex-col justify-center">
              <h2 className="text-xl font-bold">Nome Sobrenome</h2>
              <p className="text-sm text-text-secondary font-medium">Matricula: {`${Math.floor(Math.random() * 10000000)}`}ABC</p>
            </div>
          </div>

          <MetricsCard
            metrics={[
              { label: 'Check-ins realizados', value: 10 },
              { label: 'Presenças confirmadas', value: 5 },
              { label: 'Entrevistas realizadas', value: 1 }
            ]}
          />

        </Card>

        {/* Seletor de Perfil / Dev Switcher para testes e demonstrações */}
        <Card className="flex flex-col gap-3 border-primary/30 bg-primary-light/20">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-primary text-sm">Modo de Testes — Perfil Ativo</h3>
            <span className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-white uppercase">
              {currentRole}
            </span>
          </div>
          <p className="text-xs text-text-secondary">
            Alterne o perfil abaixo para testar o comportamento dos botões, navegação e rotas protegidas:
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 mt-1">
            <Button
              variant={currentRole === ROLES.TRAINEE ? "primary" : "secondary"}
              className="text-xs py-2 min-h-0"
              onClick={() => switchRole(ROLES.TRAINEE)}
            >
              🎓 Trainee
            </Button>
            <Button
              variant={currentRole === ROLES.AVALIADOR ? "primary" : "secondary"}
              className="text-xs py-2 min-h-0"
              onClick={() => switchRole(ROLES.AVALIADOR)}
            >
              🔍 Avaliador
            </Button>
            <Button
              variant={currentRole === ROLES.GESTOR ? "primary" : "secondary"}
              className="text-xs py-2 min-h-0"
              onClick={() => switchRole(ROLES.GESTOR)}
            >
              👔 Gestor
            </Button>
            <Button
              variant={currentRole === ROLES.ADMIN ? "primary" : "secondary"}
              className="text-xs py-2 min-h-0"
              onClick={() => switchRole(ROLES.ADMIN)}
            >
              🛠️ Admin
            </Button>
          </div>
        </Card>

        {/* Botão de deslogar (leva para a tela de login) */}
        <Button
          variant="ghost"
          className="text-warning font-bold mt-2 hover:bg-warning-light/50"
          onClick={() => navigate('/login')}
        >
          Sair da conta
        </Button>

      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
};