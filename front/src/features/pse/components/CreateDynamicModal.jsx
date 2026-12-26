import { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { PchHeatmapPanel } from "./PchHeatmapPanel";

export function CreateDynamicModal({
  isOpen,
  onClose,
  onCreate,
  editingSession = null,
  onUpdate,
  heatmapCandidates = [], // [ETAPA 06] candidatos da dinâmica para o Mapa de Calor
  pseEdition = "",
}) {
  const isEditing = Boolean(editingSession);

  // [ETAPA 06] Modo do modal: 'pch' (Mapa de Calor) ou 'manual' (formulário)
  const [mode, setMode] = useState("pch");
  const [pchHint, setPchHint] = useState("");

  const [date, setDate] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFim, setHoraFim] = useState("");
  const [location, setLocation] = useState("");
  const [availableSeats, setAvailableSeats] = useState("10");
  const [liderBancaId, setLiderBancaId] = useState("");
  const [error, setError] = useState("");
  const [leaders, setLeaders] = useState([]);
  const [loadingLeaders, setLoadingLeaders] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const fetchLeaders = async () => {
      setLoadingLeaders(true);
      try {
        const snap = await getDocs(collection(db, "users"));
        const allUsers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const validLeaders = allUsers.filter(u => u.cargo && u.cargo !== "trainee");
        setLeaders(validLeaders);
      } catch (err) {
        // console.error("Erro ao buscar líderes", err);
      } finally {
        setLoadingLeaders(false);
      }
    };
    fetchLeaders();
  }, [isOpen]);

  // DIDÁTICO: Quando o modal abre em modo de edição, converte DD/MM/AAAA para AAAA-MM-DD
  // (formato exigido pelo input HTML type="date") e pré-preenche os dados atuais da sessão.
  // Quando abre em modo de criação (editingSession === null), limpa todos os campos.
  useEffect(() => {
    if (!isOpen) return;
    setError("");
    setPchHint("");
    // Edição abre direto no formulário; criação abre no Mapa de Calor
    setMode(editingSession ? "manual" : "pch");

    if (editingSession) {
      let isoDate = "";
      if (editingSession.date && editingSession.date.includes("/")) {
        const [day, month, year] = editingSession.date.split("/");
        isoDate = `${year}-${month}-${day}`;
      } else if (editingSession.date) {
        isoDate = editingSession.date;
      }

      const fallbackTimes = (editingSession.time || "").split(" - ");
      setDate(isoDate);
      setHoraInicio(editingSession.horaInicio || fallbackTimes[0]?.trim() || "");
      setHoraFim(editingSession.horaFim || fallbackTimes[1]?.trim() || "");
      setLocation(editingSession.local || editingSession.location || "");
      setAvailableSeats(
        String(
          editingSession.maxLimit ??
            editingSession.maxVagas ??
            editingSession.availableSeats ??
            10
        )
      );
    } else {
      setDate("");
      setHoraInicio("");
      setHoraFim("");
      setLocation("");
      setAvailableSeats("10");
      setLiderBancaId("");
    }
  }, [isOpen, editingSession]);

  if (!isOpen) return null;

  // [ETAPA 06] Recebe a sugestão do Mapa de Calor e pré-preenche o formulário (tudo editável)
  const handleUsePchSlot = (suggestion) => {
    setDate(suggestion.date);
    setHoraInicio(suggestion.horaInicio);
    setHoraFim(suggestion.horaFim);
    setAvailableSeats(String(suggestion.suggestedSeats));
    setLiderBancaId(suggestion.suggestedLeaderId);
    setPchHint(
      `✨ Horário sugerido pela PCH aplicado (${suggestion.horaInicio}–${suggestion.horaFim}). Revise, informe a sala e confirme.`
    );
    setMode("manual");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!date || !horaInicio || !horaFim || !location) {
      setError("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    if (horaFim <= horaInicio) {
      setError("A hora de término deve ser posterior à hora de início.");
      return;
    }

    const parsedSeats = Number(availableSeats);
    if (!parsedSeats || parsedSeats < 1) {
      setError("Informe um limite válido de pelo menos 1 vaga.");
      return;
    }

    // DIDÁTICO: Impede reduzir o limite de vagas abaixo do número de candidatos já inscritos na sessão
    const currentEnrolled =
      editingSession?.totalCandidates ?? editingSession?.inscritosCount ?? 0;
    if (isEditing && parsedSeats < currentEnrolled) {
      setError(
        `Esta sessão já possui ${currentEnrolled} candidato(s) inscrito(s). O limite de vagas não pode ser menor que ${currentEnrolled}.`
      );
      return;
    }

    setError("");

    const [year, month, day] = date.split("-");
    const formattedDate = `${day}/${month}/${year}`;

    if (isEditing && onUpdate) {
      // DIDÁTICO: Na edição, enviamos APENAS os campos editáveis para preservar intactos
      // o status atual, o líder da banca, os grupos sorteados e as presenças!
      await onUpdate(editingSession.id, {
        date: formattedDate,
        time: `${horaInicio} - ${horaFim}`,
        horaInicio,
        horaFim,
        local: location,
        location,
        availableSeats: parsedSeats,
        maxVagas: parsedSeats,
        title: `Dinâmica ${formattedDate}`,
      });
    } else {
      onCreate({
        date: formattedDate,
        time: `${horaInicio} - ${horaFim}`,
        horaInicio,
        horaFim,
        local: location,
        location,
        availableSeats: parsedSeats,
        maxVagas: parsedSeats,
        liderBancaId: null,
        liderBancaName: null,
        evaluatorIds: [],
        inscritosCount: 0,
        status: "agendada",
        title: `Dinâmica ${formattedDate}`,
      });
    }

    // Limpa o formulário e fecha o modal
    setDate("");
    setHoraInicio("");
    setHoraFim("");
    setLocation("");
    setLiderBancaId("");
    onClose();
  };

  const minAllowedSeats = isEditing
    ? Math.max(1, editingSession?.totalCandidates ?? editingSession?.inscritosCount ?? 0)
    : 1;

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className={`w-full ${mode === "pch" && !isEditing ? "max-w-3xl" : "max-w-lg"} rounded-3xl border border-white/80 bg-white p-6 shadow-2xl my-8`}>

        {/* Cabeçalho do Modal */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div>
            <h2 className="text-xl font-bold text-text-primary">
              {isEditing ? "Editar Dinâmica" : "Criar Nova Dinâmica"}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              {isEditing
                ? "Atualize a data, horário, sala ou limite de vagas desta sessão."
                : "Cadastre um novo dia e horário de avaliação para o PSE."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-text-secondary hover:bg-surface-muted hover:text-text-primary"
          >
            ✕
          </button>
        </div>

        {/* [ETAPA 06] Seletor de modo (somente na criação) */}
        {!isEditing && (
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-surface-muted/60 p-1">
            {[
              { id: "pch", label: "🔥 Melhores Horários (PCH)" },
              { id: "manual", label: "✏️ Preencher Manualmente" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                  mode === opt.id ? "bg-white text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {!isEditing && mode === "pch" ? (
          <div className="mt-4">
            <PchHeatmapPanel
              candidates={heatmapCandidates}
              pseEdition={pseEdition}
              onUseSlot={handleUsePchSlot}
            />
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">

          {pchHint ? (
            <div className="rounded-xl border border-primary/30 bg-primary-light/40 p-3 text-xs font-bold text-primary">
              {pchHint}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-xl border border-error/40 bg-error-light p-3 text-xs font-bold text-error">
              {error}
            </div>
          ) : null}

          {/* Data */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Data da Dinâmica *
            </label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          {/* Horário */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Hora de Início *
              </label>
              <Input
                type="time"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Hora de Término *
              </label>
              <Input
                type="time"
                value={horaFim}
                onChange={(e) => setHoraFim(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Local / Sala */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Local / Sala *
            </label>
            <Input
              placeholder="Ex: Sala 02 (Bloco A)"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
          </div>

          {/* Limite de Vagas */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Limite de Vagas *
            </label>
            <Input
              type="number"
              min={minAllowedSeats}
              value={availableSeats}
              onChange={(e) => setAvailableSeats(e.target.value)}
              required
            />
          </div>

          {/* Botões */}
          <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary">
              {isEditing ? "Salvar Alterações" : "✨ Criar Sessão de Dinâmica"}
            </Button>
          </div>

        </form>
        )}

      </div>
    </div>
  );
}
