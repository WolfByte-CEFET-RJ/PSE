import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../../../../app/services/firebase";
import { useAuth } from "../../../../app/auth/AuthContext";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import { Input } from "../../../../components/ui/Input/Input";
import { Select } from "../../../../components/ui/Select/Select";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../../../app/config/navigation";

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const PCD_OPTIONS = [
  { value: "nao", label: "Não" },
  { value: "sim", label: "Sim" },
];

const NEURO_OPTIONS = [
  { value: "nao", label: "Não" },
  { value: "TEA", label: "TEA" },
  { value: "TDAH", label: "TDAH" },
  { value: "Hiperatividade", label: "Hiperatividade" },
  { value: "outro", label: "Outro" },
];

function formatPhone(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function HealthFormPage() {
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const currentYear = String(new Date().getFullYear());
  const isUpToDate = String(user?.ultimoFormSaudeAno ?? "") === currentYear;

  const [pcd, setPcd] = useState(user?.pcd ? "sim" : "nao");
  const [neurodivergente, setNeurodivergente] = useState(user?.neurodivergente || "nao");
  const [alergias, setAlergias] = useState(user?.saude?.alergias ?? "");
  const [condicoesSaude, setCondicoesSaude] = useState(user?.saude?.condicoesSaude ?? "");
  const [medicamentos, setMedicamentos] = useState(user?.saude?.medicamentos ?? "");
  const [contatoEmergenciaNome, setContatoEmergenciaNome] = useState(
    user?.saude?.contatoEmergenciaNome ?? ""
  );
  const [contatoEmergenciaTelefone, setContatoEmergenciaTelefone] = useState(
    user?.saude?.contatoEmergenciaTelefone ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const userInitials = (user?.name ?? "U")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user?.id || saving) return;

    setSaving(true);
    setMessage("");
    setError("");
    try {
      const saude = {
        alergias: alergias.trim(),
        condicoesSaude: condicoesSaude.trim(),
        medicamentos: medicamentos.trim(),
        contatoEmergenciaNome: contatoEmergenciaNome.trim(),
        contatoEmergenciaTelefone: contatoEmergenciaTelefone.trim(),
      };
      const isPcd = pcd === "sim";

      await updateDoc(doc(db, "users", user.id), {
        pcd: isPcd,
        neurodivergente,
        saude,
        ultimoFormSaudeAno: currentYear,
        saudeAtualizadoEm: serverTimestamp(),
      });

      setUser((prev) =>
        prev
          ? {
              ...prev,
              pcd: isPcd,
              neurodivergente,
              saude,
              ultimoFormSaudeAno: currentYear,
            }
          : prev
      );
      setMessage(`✅ Formulário de saúde de ${currentYear} salvo com sucesso!`);
    } catch (_err) {
      setError("❌ Não foi possível salvar o formulário de saúde. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 md:px-8">
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para o Perfil"
            variant="secondary"
            onClick={() => navigate("/perfil")}
            className="h-10 w-10 shrink-0"
          >
            <BackArrowIcon />
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title="Formulário de Saúde Anual" initials={userInitials} />
          </div>
        </div>

        <Card className="flex flex-col gap-5 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/70 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                Atualização Anual • {currentYear}
              </span>
              <h2 className="text-xl font-bold text-text-primary mt-0.5">
                Informações de Saúde & Acessibilidade
              </h2>
              <p className="text-xs text-text-secondary mt-1">
                Essas informações são renovadas uma vez por ano para segurança e acolhimento dos membros em atividades e eventos do Ramo.
              </p>
            </div>
            <Badge variant={isUpToDate ? "success" : "warning"} className="shrink-0 self-start sm:self-center">
              {isUpToDate ? `✅ Em dia (${currentYear})` : `⏳ Pendente (${currentYear})`}
            </Badge>
          </div>

          <form className="grid gap-4" onSubmit={handleSubmit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-text-secondary">Neurodivergente</span>
                <Select
                  options={NEURO_OPTIONS}
                  value={neurodivergente}
                  onChange={(e) => setNeurodivergente(e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-text-secondary">PCD</span>
                <Select
                  options={PCD_OPTIONS}
                  value={pcd}
                  onChange={(e) => setPcd(e.target.value)}
                />
              </label>
            </div>

            <div className="rounded-xl border border-info/30 bg-info-light/30 px-3.5 py-2.5 text-xs text-text-secondary leading-relaxed">
              <strong className="text-primary">Informação para a banca:</strong> os dados de{" "}
              <strong>PCD</strong> e <strong>neurodivergência</strong> são carregados do seu perfil e{" "}
              exibidos como um símbolo discreto para os avaliadores na <strong>dinâmica em grupo</strong>,
              garantindo acolhimento e acessibilidade. Você pode atualizá-los acima sempre que necessário.
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-text-secondary">
                Alergias (opcional)
              </span>
              <Input
                type="text"
                placeholder="Ex: poeira, medicamentos, alimentos..."
                value={alergias}
                onChange={(e) => setAlergias(e.target.value)}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-text-secondary">
                Condições de saúde relevantes (opcional)
              </span>
              <Input
                type="text"
                placeholder="Ex: asma, diabetes, mobilidade reduzida..."
                value={condicoesSaude}
                onChange={(e) => setCondicoesSaude(e.target.value)}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-text-secondary">
                Medicamentos de uso contínuo (opcional)
              </span>
              <Input
                type="text"
                placeholder="Deixe em branco se não utilizar"
                value={medicamentos}
                onChange={(e) => setMedicamentos(e.target.value)}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2 border-t border-border/60 pt-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-text-secondary">
                  Contato de emergência (nome)
                </span>
                <Input
                  type="text"
                  placeholder="Nome de familiar ou responsável"
                  value={contatoEmergenciaNome}
                  onChange={(e) => setContatoEmergenciaNome(e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-text-secondary">
                  Telefone de emergência
                </span>
                <Input
                  type="text"
                  placeholder="(00) 91234-5678"
                  maxLength={15}
                  value={contatoEmergenciaTelefone}
                  onChange={(e) => setContatoEmergenciaTelefone(formatPhone(e.target.value))}
                />
              </label>
            </div>

            {message && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-success bg-success-light p-3 text-xs font-bold text-success"
              >
                {message}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-error/40 bg-error-light/30 p-3 text-xs font-bold text-error"
              >
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border/60">
              <Button type="button" variant="ghost" onClick={() => navigate("/perfil")}>
                Voltar
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Salvando..." : `💾 Salvar Formulário de ${currentYear}`}
              </Button>
            </div>
          </form>
        </Card>
      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
}
