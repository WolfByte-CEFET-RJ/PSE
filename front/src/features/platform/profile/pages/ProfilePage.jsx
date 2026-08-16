import { useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { Card } from "../../../../components/ui/Card/Card"
import { Button } from "../../../../components/ui/Button/Button"
import { navigationItems } from "../../home/mocks/home.data"
import { useAuth } from "../../../../app/auth/AuthContext"
import { ROLES } from "../../../../app/auth/roles"
import { ProfileIcon } from "../../../../components/icons/icons"
import { MetricsCard } from "../../../../components/composed/MetricsCard/MetricsCard"
// Importa a função real de logout do Firebase
import { atualizarFotoPerfil, fazerLogout } from "../../../../app/services/authService"

export const ProfilePage = () => {
  const navigate = useNavigate();
  // Pega o usuário logado e o cargo do contexto global (AuthContext)
  const { user, setUser, currentRole, switchRole } = useAuth();
  const photoInputRef = useRef(null);
  const [photoError, setPhotoError] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    if (!file || !user?.id) return;

    setPhotoError("");
    if (!file.type.startsWith("image/")) {
      setPhotoError("Escolha um arquivo de imagem.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("A imagem deve ter no máximo 5 MB.");
      return;
    }

    setUploadingPhoto(true);
    try {
      const photoURL = await atualizarFotoPerfil(user.id, file);
      setUser((currentUser) => ({ ...currentUser, photoURL }));
    } catch (error) {
      console.error("Não foi possível atualizar a foto de perfil.", error);
      setPhotoError("Não foi possível enviar a foto. Tente novamente.");
    } finally {
      setUploadingPhoto(false);
      event.target.value = "";
    }
  }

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
            <div className="relative flex h-32 w-32 items-center justify-center overflow-visible rounded-full bg-blue-200">
              {user?.photoURL ? (
                <img src={user.photoURL} alt="Foto de perfil" className="h-full w-full rounded-full object-cover" />
              ) : (
                <ProfileIcon />
              )}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handlePhotoChange}
              />
              <button
                type="button"
                aria-label="Adicionar foto de perfil"
                title="Adicionar foto de perfil"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-primary text-white shadow-sm transition hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70"
              >
                {uploadingPhoto ? (
                  <span className="text-xl leading-none">…</span>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                  </svg>
                )}
              </button>
            </div>
            <div className="flex flex-col justify-center items-center">
              {/* Exibe o nome real do usuário logado vindo do Firestore */}
              <h2 className="text-xl font-bold">{user?.name ?? 'Usuário'}</h2>
              {/* Exibe a matrícula real do usuário logado vindo do Firestore */}
              <p className="text-sm text-text-secondary font-medium">Matrícula: {user?.matricula ?? '---'}</p>
            </div>
            {photoError && <p className="text-xs text-error">{photoError}</p>}
            {!photoError && <p className="text-xs text-text-secondary">Adicione uma foto de perfil (opcional).</p>}
          </div>

          {/* Card de Frequência & Desempenho do Trainee na Etapa do Case */}
          <div className="rounded-2xl border border-primary/20 bg-primary-light/30 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">Desempenho no Case • Frequência</span>
                <h3 className="text-lg font-bold text-text-primary mt-0.5">Porcentagem de Presença</h3>
              </div>
              <span className="rounded-full bg-success-soft px-3.5 py-1 text-sm font-extrabold text-success border border-success/30">
                85% Frequência
              </span>
            </div>

            {/* Barra de Progresso em Porcentagem */}
            <div className="w-full bg-surface rounded-full h-3.5 overflow-hidden border border-border/80">
              <div
                className="bg-primary h-full rounded-full transition-all duration-500"
                style={{ width: "85%" }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-medium text-text-secondary pt-1">
              <span>10 de 12 Aulas Assistidas</span>
              <span>2 Faltas</span>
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

        {/* Botão de logout real — chama o Firebase e redireciona para /login */}
        <Button
          variant="ghost"
          className="text-warning font-bold mt-2 hover:bg-warning-light/50"
          onClick={async () => {
            // fazerLogout() encerra a sessão no Firebase.
            // O onAuthStateChanged no AuthContext detecta isso e limpa o user.
            await fazerLogout();
            navigate('/login');
          }}
        >
          Sair da conta
        </Button>

      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
};
