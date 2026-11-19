import { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { PchHeatmapPanel } from "./PchHeatmapPanel";

export function CreateInterviewModal({
  isOpen,
  onClose,
  onCreate,
  candidates = [], // [ETAPA 06 - 6B] candidatos da etapa de entrevista para o Mapa de Calor
  pseEdition = "",
}) {
  // [ETAPA 06 - 6B] Alterna entre o Mapa de Calor PCH e o preenchimento manual
  const [panelTab, setPanelTab] = useState("pch");
  const [pchHint, setPchHint] = useState("");

  const [date, setDate] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFim, setHoraFim] = useState("");
  const [location, setLocation] = useState("");
  const [mode, setMode] = useState("Presencial");
  const [selectedInterviewerId, setSelectedInterviewerId] = useState("");
  const [manualInterviewer, setManualInterviewer] = useState("");
  const [interviewers, setInterviewers] = useState([]);
  const [loadingInterviewers, setLoadingInterviewers] = useState(false);
  const [error, setError] = useState("");

  // Buscar avaliadores/membros/gestores no Firestore
  useEffect(() => {
    if (!isOpen) return;
    const fetchInterviewers = async () => {
      setLoadingInterviewers(true);
      try {
        const snap = await getDocs(collection(db, "users"));
        const allUsers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const validInterviewers = allUsers.filter((u) => u.cargo && u.cargo !== "trainee");
        setInterviewers(validInterviewers);
      } catch (err) {
        // console.error("Erro ao carregar entrevistadores:", err);
      } finally {
        setLoadingInterviewers(false);
      }
    };
    fetchInterviewers();
  }, [isOpen]);

  // Reinicia o modo ao abrir o modal
  useEffect(() => {
    if (!isOpen) return;
    setPanelTab("pch");
    setPchHint("");
    setError("");
  }, [isOpen]);

  if (!isOpen) return null;

  // [ETAPA 06 - 6B] Pré-preenche o formulário com o horário + entrevistador livre sugerido pelo Mapa de Calor
  const handleUsePchSlot = (suggestion) => {
    setDate(suggestion.date);
    setHoraInicio(suggestion.horaInicio);
    setHoraFim(suggestion.horaFim);
    if (suggestion.suggestedLeaderId) {
      setSelectedInterviewerId(suggestion.suggestedLeaderId);
      setManualInterviewer("");
    }
    setPchHint(
      `✨ Horário e entrevistador sugeridos pela PCH aplicados (${suggestion.horaInicio}–${suggestion.horaFim}). Escolha Presencial/Online, informe a sala ou link e confirme.`
    );
    setPanelTab("manual");
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!date || !horaInicio || !horaFim || !location) {
      setError("Por favor, preencha todos os campos obrigatórios (*).");
      return;
    }

    const interviewerUser = interviewers.find((i) => i.id === selectedInterviewerId);
    const interviewerName = interviewerUser?.nome ?? manualInterviewer.trim();
    if (!interviewerName) {
      setError("Por favor, selecione ou informe o entrevistador responsável.");
      return;
    }

    setError("");

    const [year, month, day] = date.split("-");
    const formattedDate = `${day}/${month}/${year}`;

    onCreate({
      candidateId: null,
      candidateName: null,
      candidateEmail: null,
      candidateMatricula: null,
      team: "Geral",
      equipe: "Geral",
      date: formattedDate,
      data: formattedDate,
      time: `${horaInicio} - ${horaFim}`,
      horaInicio,
      horaFim,
      location,
      local: location,
      mode,
      interviewer: interviewerName,
      interviewerId: selectedInterviewerId || null,
      status: "disponivel",
    });

    // Resetar formulário
    setDate("");
    setHoraInicio("");
    setHoraFim("");
    setLocation("");
    setSelectedInterviewerId("");
    setManualInterviewer("");
    setError("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className={`w-full ${panelTab === "pch" ? "max-w-3xl" : "max-w-lg"} rounded-3xl border border-white/80 bg-white p-6 shadow-2xl my-8`}>

        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Cadastrar Horário de Entrevista Individual</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Abra um novo dia e horário disponível para agendamento dos trainees da Etapa 3.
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

        {/* [ETAPA 06 - 6B] Alternador Mapa de Calor (PCH) vs Manual */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-surface-muted/60 p-1">
          {[
            { id: "pch", label: "🔥 Melhores Horários (PCH)" },
            { id: "manual", label: "✏️ Preencher Manualmente" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPanelTab(opt.id)}
              className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                panelTab === opt.id
                  ? "bg-white text-primary shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {panelTab === "pch" ? (
          <div className="mt-4">
            <PchHeatmapPanel
              candidates={candidates}
              pseEdition={pseEdition}
              ratio={1}
              unscheduledLabel="Só quem ainda não agendou entrevista"
              showTeams
              onUseSlot={handleUsePchSlot}
            />
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">

          {pchHint && (
            <div className="rounded-xl border border-primary/30 bg-primary-light/40 p-3 text-xs font-bold text-primary">
              {pchHint}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-danger/40 bg-danger-light p-3 text-xs font-bold text-danger">
              ⚠️ {error}
            </div>
          )}

          {/* Data da Entrevista */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Data da Entrevista *
            </label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          {/* Horário da Sessão */}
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

          {/* Modalidade da Entrevista */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Modalidade da Entrevista *
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => { setMode("Presencial"); setLocation(""); }}
                className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  mode === "Presencial"
                    ? "border-primary bg-primary text-white shadow-xs"
                    : "border-border bg-background text-text-secondary hover:bg-surface-muted"
                }`}
              >
                Presencial (Física)
              </button>
              <button
                type="button"
                onClick={() => { setMode("Online (Remoto)"); setLocation(""); }}
                className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  mode === "Online (Remoto)"
                    ? "border-primary bg-primary text-white shadow-xs"
                    : "border-border bg-background text-text-secondary hover:bg-surface-muted"
                }`}
              >
                Online (Remoto)
              </button>
            </div>
          </div>

          {/* Campo Dinâmico conforme a Modalidade */}
          <div>
            {mode === "Presencial" ? (
              <div>
                <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                  Local / Sala Física *
                </label>
                <Input
                  placeholder="Ex: Sala 02 ou Laboratório WolfByte (Bloco B)"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                />
                <span className="text-[11px] text-text-muted mt-1 block">
                  Informe o local físico no campus para o comparecimento do candidato.
                </span>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                  Link da Videochamada (Google Meet / Zoom / Teams) *
                </label>
                <Input
                  type="url"
                  placeholder="https://meet.google.com/..."
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                />
                <span className="text-[11px] text-text-muted mt-1 block">
                  Informe o link da sala virtual para a entrevista remota.
                </span>
              </div>
            )}
          </div>

          {/* Entrevistador Responsável */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Entrevistador Responsável *
            </label>
            <select
              value={selectedInterviewerId}
              onChange={(e) => {
                setSelectedInterviewerId(e.target.value);
                if (e.target.value) setManualInterviewer("");
              }}
              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-text-primary focus:outline-none"
            >
              <option value="">Selecione um membro/gestor ou digite abaixo</option>
              {interviewers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome} ({u.cargo ?? "Membro"})
                </option>
              ))}
            </select>

            {!selectedInterviewerId && (
              <Input
                placeholder="Ou digite o nome do entrevistador (Ex: Prof. Ricardo)..."
                value={manualInterviewer}
                onChange={(e) => setManualInterviewer(e.target.value)}
                className="mt-2 text-xs"
              />
            )}
          </div>

          {/* Rodapé com botões */}
          <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary">
              ✨ Abrir Horário de Entrevista
            </Button>
          </div>

        </form>
        )}

      </div>
    </div>
  );
}
