import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../platform/home/mocks/home.data";
import { useAuth } from "../../../app/auth/AuthContext";

function BackArrowIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const teamOptions = [
  { label: "WolfByte (IA & Web)", value: "WolfByte (IA & Web)" },
  { label: "WolfBotz (Robótica)", value: "WolfBotz (Robótica)" },
  { label: "FótonWolf (Optoeletrônica)", value: "FótonWolf (Optoeletrônica)" },
  { label: "RocketWolf (Aeroespacial)", value: "RocketWolf (Aeroespacial)" },
  { label: "SocialWolf (Impacto Social)", value: "SocialWolf (Impacto Social)" },
  { label: "Gestão Operacional", value: "Gestão Operacional" },
];

export function ApplicationSummaryPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Estado para controlar se os campos estão abertos para edição ou apenas leitura
  const [isEditing, setIsEditing] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Estado com os dados do formulário de inscrição
  const [formData, setFormData] = useState({
    name: user?.name || "Rafael Souza",
    email: user?.email || "rafael@pse.com.br",
    matricula: "1234567ABC",
    team: "WolfByte (IA & Web)",
    phone: "(81) 99999-8888",
  });

  // Cópias dos dados caso o usuário cancele a edição
  const [tempData, setTempData] = useState(formData);

  const handleStartEdit = () => {
    setTempData(formData);
    setIsEditing(true);
    setSavedSuccess(false);
  };

  const handleCancelEdit = () => {
    setFormData(tempData);
    setIsEditing(false);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    setIsEditing(false);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 4000);
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">
        
        {/* Cabeçalho com botão de Voltar */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para a Home"
            variant="secondary"
            onClick={() => navigate(-1)}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Resumo da Inscrição" initials="RF" />
          </div>
        </div>

        {/* Card de Status da Inscrição */}
        <Card className="flex items-center justify-between border-success/30 bg-success-light/30 py-4">
          <div>
            <h3 className="font-bold text-text-primary text-base">Etapa 1: Inscrição</h3>
            <p className="text-xs text-text-secondary mt-0.5">Sua inscrição foi realizada e confirmada no sistema.</p>
          </div>
          <Badge variant="success">Concluído</Badge>
        </Card>

        {/* Alerta temporário de Sucesso ao salvar */}
        {savedSuccess ? (
          <div className="rounded-xl border border-success bg-success-light p-4 text-sm font-bold text-success">
            ✅ Informações da sua inscrição salvas com sucesso!
          </div>
        ) : null}

        {/* Card Principal dos Dados da Candidatura */}
        <Card className="flex flex-col gap-6 py-6">
          <div className="flex items-center justify-between border-b border-border/70 pb-4">
            <div>
              <h2 className="text-xl font-bold text-text-primary">Dados da sua Candidatura</h2>
              <p className="text-sm text-text-secondary mt-1">
                {isEditing
                  ? "Edite os campos desejados e clique em Confirmar e Salvar."
                  : "Estes são os dados enviados durante a sua inscrição no PSE."}
              </p>
            </div>
            {isEditing ? (
              <Badge variant="warning">Modo Edição</Badge>
            ) : null}
          </div>

          <form onSubmit={handleSaveEdit} className="flex flex-col gap-6">
            <div className="grid gap-5 md:grid-cols-2">
              
              {/* Nome Completo */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Nome Completo</span>
                {isEditing ? (
                  <Input
                    value={formData.name}
                    onChange={(e) => handleChange("name", e.target.value)}
                    required
                  />
                ) : (
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-text-primary text-base">
                    {formData.name}
                  </div>
                )}
              </div>

              {/* E-mail de Contato */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">E-mail de Contato</span>
                {isEditing ? (
                  <Input
                    type="email"
                    value={formData.email}
                    onChange={(e) => handleChange("email", e.target.value)}
                    required
                  />
                ) : (
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-text-primary text-base">
                    {formData.email}
                  </div>
                )}
              </div>

              {/* Matrícula */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Matrícula / Registro</span>
                {isEditing ? (
                  <Input
                    value={formData.matricula}
                    onChange={(e) => handleChange("matricula", e.target.value)}
                    required
                  />
                ) : (
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-text-primary text-base">
                    {formData.matricula}
                  </div>
                )}
              </div>

              {/* Equipe Desejada */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Equipe Desejada</span>
                {isEditing ? (
                  <Select
                    options={teamOptions}
                    value={formData.team}
                    onChange={(e) => handleChange("team", e.target.value)}
                  />
                ) : (
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-primary text-base">
                    {formData.team}
                  </div>
                )}
              </div>

              {/* Telefone / WhatsApp */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Telefone / WhatsApp</span>
                {isEditing ? (
                  <Input
                    value={formData.phone}
                    onChange={(e) => handleChange("phone", e.target.value)}
                  />
                ) : (
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-text-primary text-base">
                    {formData.phone}
                  </div>
                )}
              </div>

              {/* Data da Inscrição */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Data da Inscrição</span>
                <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-text-primary text-base opacity-75">
                  01 de Junho de 2026
                </div>
              </div>
            </div>

            {/* Ações / Botões do Rodapé */}
            <div className="mt-2 flex flex-col sm:flex-row gap-3 justify-end border-t border-border/70 pt-4">
              {isEditing ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleCancelEdit}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                  >
                    💾 Confirmar e Salvar
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleStartEdit}
                >
                  ✏️ Alterar Informações
                </Button>
              )}
            </div>
          </form>
        </Card>

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}

