import { useState, useEffect, useMemo } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { useAuth } from "../../../app/auth/AuthContext";
import { formatEquipeDisplayName } from "../../../app/config/pseTeams";
import { GLOBAL_SCOPE, normalizeTeamRoot } from "../../../app/services/cargosService";
import { isEligibleForEvaluator } from "../../../app/services/systemService";
import { listPchWithModesBySemester } from "../../../app/services/pchService";
import { autoGenerateInterviewSlots } from "../../../app/services/smartMatchingEngine";
import {
  DEFAULT_INTERVIEW_ROOM,
  MAX_INTERVIEWS_PER_ROOM_SLOT,
  MAX_SLOTS_PER_EVALUATOR,
  getEvaluatorSlotCount,
  getRoomSlotOverlapCount,
  hasEvaluatorTimeConflict,
  isSaturdayDate,
} from "../../../app/services/interviewService";
import { filterEvaluatorsBySearch, normalizeSearchText } from "../../../app/utils/evaluatorSearch";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { PchHeatmapPanel } from "./PchHeatmapPanel";

const EXCLUDE_SATURDAY = ["sab"];

export function CreateInterviewModal({
  isOpen,
  onClose,
  onCreate,
  onAutoGenerate = null,
  existingSlots = [],
  rooms = [],
  candidates = [],
  pseEdition = "",
  coverageByTeam = null, // { CS: { needed, slots, deficit }, RAS: { needed, slots, deficit } }
}) {
  const { activeSemester, activeTeamScope } = useAuth();

  const defaultTeamRoot =
    activeTeamScope && activeTeamScope !== GLOBAL_SCOPE
      ? normalizeTeamRoot(activeTeamScope)
      : "CS";
  const [selectedTeamRoot, setSelectedTeamRoot] = useState(defaultTeamRoot);

  // 3 modos: 'pch' (Mapa de Calor dos avaliadores), 'auto' (gerador automático), 'manual'
  const [panelTab, setPanelTab] = useState("pch");
  const [pchHint, setPchHint] = useState("");

  const roomOptions = useMemo(() => {
    const names = Array.isArray(rooms)
      ? rooms.map((r) => (typeof r === "string" ? r : r.name)).filter(Boolean)
      : [];
    if (names.length === 0) return [DEFAULT_INTERVIEW_ROOM];
    return Array.from(new Set(names));
  }, [rooms]);

  const [date, setDate] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFim, setHoraFim] = useState("");
  const [location, setLocation] = useState(DEFAULT_INTERVIEW_ROOM);
  const [mode, setMode] = useState("Presencial");

  // Até 2 avaliadores da equipe (ideal: dupla; fallback: 1)
  const [selectedInterviewerId, setSelectedInterviewerId] = useState("");
  const [selectedInterviewer2Id, setSelectedInterviewer2Id] = useState("");
  const [manualInterviewer, setManualInterviewer] = useState("");
  const [interviewerSearch, setInterviewerSearch] = useState("");
  const [interviewer2Search, setInterviewer2Search] = useState("");

  const [interviewers, setInterviewers] = useState([]);
  const [pchData, setPchData] = useState({ slotsByUser: {}, modesByUser: {} });
  const [loadingInterviewers, setLoadingInterviewers] = useState(false);

  // Estado do Gerador Automático
  const [autoTargetCount, setAutoTargetCount] = useState("1");
  const [autoGenerating, setAutoGenerating] = useState(false);

  const [error, setError] = useState("");

  // Buscar avaliadores aptos + PCH do semestre
  useEffect(() => {
    if (!isOpen) return;
    const fetchData = async () => {
      setLoadingInterviewers(true);
      try {
        const evalQ = query(
          collection(db, "users"),
          where("cargo", "in", ["gestor", "avaliador", "admin", "lider", "membro"])
        );
        const [snap, memberPch] = await Promise.all([
          getDocs(evalQ),
          listPchWithModesBySemester(activeSemester).catch(() => ({
            slotsByUser: {},
            modesByUser: {},
          })),
        ]);

        const validInterviewers = snap.docs
          .filter((d) => {
            const data = d.data();
            if (data.status === "inativo") return false;
            return isEligibleForEvaluator(data.semestreIngresso, activeSemester, data.cargo);
          })
          .map((d) => {
            const data = d.data();
            const nome = data.nome || data.name || "Sem nome";
            const rawTeam = (data.equipes ?? [])[0];
            const teamRoots = Array.from(
              new Set(
                [
                  ...(Array.isArray(data.equipes)
                    ? data.equipes.map((t) => normalizeTeamRoot(t))
                    : []),
                  ...(Array.isArray(data.cargosAtivos)
                    ? data.cargosAtivos.map((c) => normalizeTeamRoot(c?.equipe))
                    : []),
                ].filter(Boolean)
              )
            );
            const initials = nome
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return {
              id: d.id,
              nome,
              name: nome,
              cargo: data.cargo,
              team: rawTeam ? formatEquipeDisplayName(rawTeam) : "Ramo IEEE",
              teamRoots,
              initials,
              slots: memberPch.slotsByUser[d.id] ?? [],
              slotModes: memberPch.modesByUser[d.id] ?? {},
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));

        setInterviewers(validInterviewers);
        setPchData(memberPch);
      } catch (_err) {
        // ignore
      } finally {
        setLoadingInterviewers(false);
      }
    };
    fetchData();
  }, [isOpen, activeSemester]);

  // Reinicia estados ao abrir o modal
  useEffect(() => {
    if (!isOpen) return;
    setSelectedTeamRoot(defaultTeamRoot);
    setSelectedInterviewerId("");
    setSelectedInterviewer2Id("");
    setManualInterviewer("");
    setInterviewerSearch("");
    setInterviewer2Search("");
    setMode("Presencial");
    setLocation(roomOptions[0] || DEFAULT_INTERVIEW_ROOM);
    setPanelTab("pch");
    setPchHint("");
    setError("");
    const def = coverageByTeam?.[defaultTeamRoot]?.deficit;
    setAutoTargetCount(String(def && def > 0 ? def : 1));
  }, [isOpen, defaultTeamRoot]); // eslint-disable-line react-hooks/exhaustive-deps

  // Atualiza contagem padrão do gerador quando troca de equipe
  useEffect(() => {
    const def = coverageByTeam?.[selectedTeamRoot]?.deficit;
    if (typeof def === "number" && def > 0) {
      setAutoTargetCount(String(def));
    }
  }, [selectedTeamRoot, coverageByTeam]);

  const teamInterviewers = useMemo(
    () =>
      interviewers.filter(
        (u) => Array.isArray(u.teamRoots) && u.teamRoots.includes(selectedTeamRoot)
      ),
    [interviewers, selectedTeamRoot]
  );

  // Prévia em tempo real do gerador automático
  const autoPreview = useMemo(() => {
    if (panelTab !== "auto") return { generated: [], warnings: [] };
    return autoGenerateInterviewSlots({
      evaluators: teamInterviewers,
      rooms: roomOptions,
      existingSlots,
      neededCount: Number(autoTargetCount) || 0,
      teamDisplay: formatEquipeDisplayName(selectedTeamRoot),
      teamRoot: selectedTeamRoot,
    });
  }, [panelTab, teamInterviewers, roomOptions, existingSlots, autoTargetCount, selectedTeamRoot]);

  if (!isOpen) return null;

  const teamCandidates = candidates.filter(
    (c) => normalizeTeamRoot(c.team) === selectedTeamRoot
  );

  const normalizedSearch1 = normalizeSearchText(interviewerSearch);
  const matches1 = normalizedSearch1
    ? filterEvaluatorsBySearch(
        teamInterviewers.filter((u) => u.id !== selectedInterviewer2Id),
        normalizedSearch1,
        8
      )
    : [];
  const hasExactMatch1 = normalizedSearch1
    ? teamInterviewers.some((u) => normalizeSearchText(u.name) === normalizedSearch1)
    : false;
  const selectedInterviewer = teamInterviewers.find((i) => i.id === selectedInterviewerId) || null;

  const normalizedSearch2 = normalizeSearchText(interviewer2Search);
  const matches2 = normalizedSearch2
    ? filterEvaluatorsBySearch(
        teamInterviewers.filter((u) => u.id !== selectedInterviewerId),
        normalizedSearch2,
        8
      )
    : [];
  const selectedInterviewer2 = teamInterviewers.find((i) => i.id === selectedInterviewer2Id) || null;

  // Contagem de entrevistas na mesma sala/horário (apenas Presencial)
  const roomOverlapCount =
    mode === "Presencial" && date && horaInicio && horaFim && location
      ? getRoomSlotOverlapCount(existingSlots, date, horaInicio, horaFim, location)
      : 0;
  const isRoomFull = mode === "Presencial" && roomOverlapCount >= MAX_INTERVIEWS_PER_ROOM_SLOT;

  const getEvalStatus = (evId) => {
    const count = getEvaluatorSlotCount(existingSlots, evId);
    const conflict =
      date && horaInicio && horaFim
        ? hasEvaluatorTimeConflict(existingSlots, date, horaInicio, horaFim, evId)
        : false;
    return { count, atLimit: count >= MAX_SLOTS_PER_EVALUATOR, conflict };
  };

  // Pré-preenche data/horário da PCH (online é sempre manual com link)
  const handleUsePchSlot = (suggestion) => {
    setDate(suggestion.date);
    setHoraInicio(suggestion.horaInicio);
    setHoraFim(suggestion.horaFim);
    if (suggestion.suggestedMode === "Online (Remoto)") {
      setMode("Online (Remoto)");
      setLocation("");
      setPchHint(
        `✨ Horário sugerido pela PCH aplicado (${suggestion.horaInicio}–${suggestion.horaFim}). Como a disponibilidade é Online, cole o link da videochamada manualmente, escolha até 2 avaliadores da equipe e confirme.`
      );
    } else {
      setMode("Presencial");
      setLocation((prev) => (roomOptions.includes(prev) ? prev : roomOptions[0] || DEFAULT_INTERVIEW_ROOM));
      setPchHint(
        `✨ Horário sugerido pela PCH aplicado (${suggestion.horaInicio}–${suggestion.horaFim}, Presencial). Confirme a sala, selecione 1 ou 2 avaliadores da equipe e salve.`
      );
    }
    setPanelTab("manual");
  };

  const handleConfirmAutoGenerate = async () => {
    if (!onAutoGenerate || autoPreview.generated.length === 0 || autoGenerating) return;
    setAutoGenerating(true);
    setError("");
    try {
      await onAutoGenerate(autoPreview.generated);
      onClose();
    } catch (_err) {
      setError("Não foi possível criar os horários automaticamente. Tente novamente.");
    } finally {
      setAutoGenerating(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!date || !horaInicio || !horaFim || !location) {
      setError("Por favor, preencha todos os campos obrigatórios (*).");
      return;
    }

    if (isSaturdayDate(date)) {
      setError("Entrevistas não podem ser marcadas aos sábados (escolha de segunda a sexta).");
      return;
    }

    if (horaFim <= horaInicio) {
      setError("A hora de término deve ser posterior à hora de início.");
      return;
    }

    if (isRoomFull) {
      setError(
        `A sala "${location}" já atingiu o limite de ${MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas neste horário. Escolha outra sala ou horário.`
      );
      return;
    }

    const interviewerName = selectedInterviewer?.name ?? manualInterviewer.trim();
    if (!interviewerName) {
      setError(
        interviewerSearch.trim()
          ? "Selecione um entrevistador sugerido abaixo ou clique em 'Usar nome externo'."
          : "Por favor, busque e selecione o entrevistador principal."
      );
      return;
    }

    if (selectedInterviewer) {
      const st1 = getEvalStatus(selectedInterviewer.id);
      if (st1.atLimit) {
        setError(
          `${selectedInterviewer.name} já atingiu o limite máximo de ${MAX_SLOTS_PER_EVALUATOR} horários nesta edição.`
        );
        return;
      }
      if (st1.conflict) {
        setError(
          `${selectedInterviewer.name} já está escalado em outra entrevista neste mesmo dia e horário.`
        );
        return;
      }
    }

    if (selectedInterviewer2) {
      const st2 = getEvalStatus(selectedInterviewer2.id);
      if (st2.atLimit) {
        setError(
          `${selectedInterviewer2.name} já atingiu o limite máximo de ${MAX_SLOTS_PER_EVALUATOR} horários nesta edição.`
        );
        return;
      }
      if (st2.conflict) {
        setError(
          `${selectedInterviewer2.name} já está escalado em outra entrevista neste mesmo dia e horário.`
        );
        return;
      }
    }

    setError("");

    const [year, month, day] = date.split("-");
    const formattedDate = `${day}/${month}/${year}`;
    const teamDisplay = formatEquipeDisplayName(selectedTeamRoot);
    const interviewerIds = [selectedInterviewer?.id, selectedInterviewer2?.id].filter(Boolean);
    const combinedName = selectedInterviewer2
      ? `${interviewerName} & ${selectedInterviewer2.name}`
      : interviewerName;

    onCreate({
      candidateId: null,
      candidateName: null,
      candidateEmail: null,
      candidateMatricula: null,
      team: teamDisplay,
      equipe: selectedTeamRoot,
      date: formattedDate,
      dateIso: date,
      data: formattedDate,
      time: `${horaInicio} - ${horaFim}`,
      horaInicio,
      horaFim,
      location,
      local: location,
      roomName: mode === "Presencial" ? location : null,
      mode,
      interviewer: combinedName,
      interviewerId: selectedInterviewer?.id || null,
      interviewer2Id: selectedInterviewer2?.id || null,
      interviewer2Name: selectedInterviewer2?.name || null,
      interviewerIds,
      backupEvaluators: [],
      backupEvaluatorIds: [],
      status: "disponivel",
    });

    setDate("");
    setHoraInicio("");
    setHoraFim("");
    setLocation(roomOptions[0] || DEFAULT_INTERVIEW_ROOM);
    setSelectedInterviewerId("");
    setSelectedInterviewer2Id("");
    setManualInterviewer("");
    setInterviewerSearch("");
    setInterviewer2Search("");
    setError("");
    onClose();
  };

  const renderEvaluatorBadgeText = (evId) => {
    const st = getEvalStatus(evId);
    const parts = [`${st.count}/${MAX_SLOTS_PER_EVALUATOR}`];
    if (st.conflict) parts.push("conflito");
    return parts.join(" • ");
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div
        className={`w-full ${
          panelTab === "pch" || panelTab === "auto" ? "max-w-3xl" : "max-w-xl"
        } rounded-3xl border border-white/80 bg-white p-6 shadow-2xl my-8`}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border/60 pb-4">
          <div>
            <h2 className="text-xl font-bold text-text-primary">
              Cadastrar Horário de Entrevista Individual
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Baseado na PCH dos avaliadores (Seg–Sex), até {MAX_SLOTS_PER_EVALUATOR} horários por avaliador e{" "}
              {MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas por sala no mesmo horário.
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

        {/* Seletor da Equipe da Entrevista */}
        <div className="mt-4 flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
            Equipe da Entrevista (somente membros desta equipe avaliam seus trainees)
          </span>
          <div className="grid grid-cols-2 gap-2">
            {[
              { root: "CS", label: "💻 WolfByte (CS)" },
              { root: "RAS", label: "🤖 WolfBotz (RAS)" },
            ].map((eq) => {
              const cov = coverageByTeam?.[eq.root];
              return (
                <button
                  key={eq.root}
                  type="button"
                  onClick={() => {
                    setSelectedTeamRoot(eq.root);
                    setSelectedInterviewerId("");
                    setSelectedInterviewer2Id("");
                    setManualInterviewer("");
                    setInterviewerSearch("");
                    setInterviewer2Search("");
                    setPchHint("");
                    setError("");
                  }}
                  className={`rounded-xl border py-2 px-3 text-xs font-bold transition cursor-pointer flex flex-col items-center gap-0.5 ${
                    selectedTeamRoot === eq.root
                      ? "border-primary bg-primary text-white shadow-xs"
                      : "border-border bg-background text-text-secondary hover:bg-surface-muted"
                  }`}
                >
                  <span>{eq.label}</span>
                  {cov && (
                    <span
                      className={`text-[10px] font-semibold ${
                        selectedTeamRoot === eq.root
                          ? "text-white/90"
                          : cov.deficit > 0
                            ? "text-warning"
                            : "text-success"
                      }`}
                    >
                      {cov.slots}/{cov.needed} horários
                      {cov.deficit > 0 ? ` (faltam ${cov.deficit})` : " ✓"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 modos: PCH (avaliadores), Gerar Automático, Manual */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-surface-muted/60 p-1">
          {[
            { id: "pch", label: "🔥 PCH (Avaliadores)" },
            { id: "auto", label: "⚡ Gerar Automático" },
            { id: "manual", label: "✏️ Manual" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setPanelTab(opt.id);
                setError("");
              }}
              className={`rounded-lg py-2 px-1 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                panelTab === opt.id
                  ? "bg-white text-primary shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {panelTab === "pch" && (
          <div className="mt-4">
            <PchHeatmapPanel
              candidates={teamCandidates}
              pseEdition={pseEdition}
              ratio={1}
              showTeams
              showModes
              evaluatorOnly
              excludeDays={EXCLUDE_SATURDAY}
              teamFilter={selectedTeamRoot}
              onUseSlot={handleUsePchSlot}
            />
          </div>
        )}

        {panelTab === "auto" && (
          <div className="mt-4 flex flex-col gap-4">
            <div className="rounded-xl border border-primary/25 bg-primary-light/20 p-3.5 text-xs text-text-primary leading-relaxed">
              <p className="font-bold text-primary mb-1">
                Como o gerador automático funciona:
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-secondary">
                <li>Usa apenas a <strong>PCH presencial</strong> dos avaliadores da equipe ({formatEquipeDisplayName(selectedTeamRoot)}) de <strong>segunda a sexta</strong> (sem sábados).</li>
                <li>Prioriza duplas (<strong>2 avaliadores</strong> por entrevista); se não houver, aloca <strong>1 avaliador</strong>.</li>
                <li>Respeita <strong>máx. {MAX_SLOTS_PER_EVALUATOR} horários por avaliador</strong>, sem conflito simultâneo e <strong>máx. {MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas por sala/horário</strong>.</li>
                <li>Entrevistas <strong>online</strong> não são geradas aqui — crie na aba <strong>Manual</strong> com o link da chamada.</li>
              </ul>
            </div>

            {error && (
              <div className="rounded-xl border border-danger/40 bg-danger-light p-3 text-xs font-bold text-danger">
                ⚠️ {error}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase text-text-secondary mb-1">
                  Quantos horários gerar?
                </label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={autoTargetCount}
                  onChange={(e) => setAutoTargetCount(e.target.value)}
                />
              </div>
              <div className="flex flex-col justify-end">
                <p className="text-[11px] text-text-secondary">
                  Salas disponíveis ({roomOptions.length}):{" "}
                  <strong className="text-text-primary">{roomOptions.join(", ")}</strong>
                </p>
                <p className="text-[11px] text-text-secondary">
                  Avaliadores com PCH carregados:{" "}
                  <strong className="text-text-primary">
                    {teamInterviewers.filter((e) => (pchData.slotsByUser[e.id]?.length ?? 0) > 0).length}
                  </strong>
                </p>
              </div>
            </div>

            {autoPreview.warnings.length > 0 && (
              <div className="rounded-xl border border-warning/50 bg-warning-light/30 p-3 text-xs font-semibold text-text-primary">
                ⚠️ {autoPreview.warnings.join(" ")}
              </div>
            )}

            <div className="max-h-60 overflow-y-auto space-y-2 rounded-xl border border-border/70 bg-background p-3">
              {loadingInterviewers ? (
                <p className="text-xs text-text-secondary animate-pulse text-center py-4">
                  Calculando melhores horários...
                </p>
              ) : autoPreview.generated.length === 0 ? (
                <p className="text-xs text-text-secondary text-center py-4">
                  Nenhum horário presencial pôde ser gerado automaticamente com as restrições atuais.
                </p>
              ) : (
                autoPreview.generated.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-white px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-text-primary">
                        {s.date} • {s.time} — {s.location}
                      </p>
                      <p className="text-[11px] text-text-secondary">
                        {s.interviewer}
                      </p>
                    </div>
                    <Badge variant={s.interviewer2Id ? "success" : "info"}>
                      {s.interviewer2Id ? "Dupla (2)" : "Individual (1)"}
                    </Badge>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-3">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={autoPreview.generated.length === 0 || autoGenerating || !onAutoGenerate}
                onClick={handleConfirmAutoGenerate}
              >
                {autoGenerating
                  ? "Criando horários..."
                  : `⚡ Criar ${autoPreview.generated.length} horário(s) automaticamente`}
              </Button>
            </div>
          </div>
        )}

        {panelTab === "manual" && (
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

            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Data da Entrevista (Seg–Sex) *
              </label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>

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

            {/* Modalidade */}
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Modalidade da Entrevista *
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMode("Presencial");
                    setLocation(roomOptions[0] || DEFAULT_INTERVIEW_ROOM);
                  }}
                  className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    mode === "Presencial"
                      ? "border-primary bg-primary text-white shadow-xs"
                      : "border-border bg-background text-text-secondary hover:bg-surface-muted"
                  }`}
                >
                  🏢 Presencial (Física)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("Online (Remoto)");
                    setLocation("");
                  }}
                  className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    mode === "Online (Remoto)"
                      ? "border-primary bg-primary text-white shadow-xs"
                      : "border-border bg-background text-text-secondary hover:bg-surface-muted"
                  }`}
                >
                  💻 Online (Sem limite de sala)
                </button>
              </div>
            </div>

            {/* Sala (CRUD) ou Link */}
            <div>
              {mode === "Presencial" ? (
                <div>
                  <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                    Sala Física *
                  </label>
                  <Select
                    placeholder=""
                    value={roomOptions.includes(location) ? location : roomOptions[0]}
                    onChange={(e) => setLocation(e.target.value)}
                    options={roomOptions.map((r) => ({ value: r, label: r }))}
                  />
                  {date && horaInicio && horaFim && (
                    <p
                      className={`text-[11px] font-semibold mt-1 ${
                        isRoomFull ? "text-error" : "text-text-secondary"
                      }`}
                    >
                      {isRoomFull
                        ? `⚠️ Sala lotada: ${roomOverlapCount}/${MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas neste horário.`
                        : `Ocupação nesta sala e horário: ${roomOverlapCount}/${MAX_INTERVIEWS_PER_ROOM_SLOT}.`}
                    </p>
                  )}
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
                  <span className="text-[11px] text-text-secondary mt-1 block">
                    Entrevistas online não têm limite de sala e o link fica protegido até o trainee agendar.
                  </span>
                </div>
              )}
            </div>

            {/* Avaliador 1 (Principal) */}
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                Entrevistador Principal * (ideal: 2 da equipe)
              </label>

              {selectedInterviewer || manualInterviewer ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary-light/20 p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      initials={
                        selectedInterviewer?.initials ||
                        manualInterviewer.trim().slice(0, 2).toUpperCase()
                      }
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-text-primary truncate">
                        {selectedInterviewer?.name || manualInterviewer}
                      </p>
                      <p className="text-[11px] text-text-secondary truncate">
                        {selectedInterviewer
                          ? `${selectedInterviewer.team} • ${renderEvaluatorBadgeText(selectedInterviewer.id)}`
                          : "Nome externo"}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    className="shrink-0 text-xs !min-h-[34px] !py-1 !px-3"
                    onClick={() => {
                      setSelectedInterviewerId("");
                      setManualInterviewer("");
                      setInterviewerSearch("");
                      setError("");
                    }}
                  >
                    Trocar
                  </Button>
                </div>
              ) : (
                <div className="rounded-xl border border-border/70 bg-background p-3 space-y-2.5">
                  <Input
                    type="text"
                    value={interviewerSearch}
                    onChange={(ev) => {
                      setInterviewerSearch(ev.target.value);
                      setError("");
                    }}
                    placeholder={
                      loadingInterviewers
                        ? "Carregando avaliadores aptos..."
                        : `Buscar avaliador da ${formatEquipeDisplayName(selectedTeamRoot)}...`
                    }
                    className="!min-h-[42px] !py-2 text-xs bg-white"
                  />
                  {normalizedSearch1 && (
                    <div className="space-y-2 pt-0.5">
                      {matches1.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {matches1.map((match) => {
                            const st = getEvalStatus(match.id);
                            const blocked = st.atLimit || st.conflict;
                            return (
                              <Button
                                key={match.id}
                                type="button"
                                variant={blocked ? "ghost" : "secondary"}
                                disabled={blocked}
                                className="text-xs !min-h-[36px] !py-1.5 !px-3"
                                onClick={() => {
                                  setSelectedInterviewerId(match.id);
                                  setManualInterviewer("");
                                  setInterviewerSearch("");
                                  setError("");
                                }}
                              >
                                + {match.name} ({st.count}/{MAX_SLOTS_PER_EVALUATOR}
                                {st.conflict ? " • ocupado" : st.atLimit ? " • limite" : ""})
                              </Button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-[11px] text-text-secondary">
                          Nenhum avaliador encontrado para "{interviewerSearch}".
                        </p>
                      )}
                      {interviewerSearch.trim().length >= 3 && !hasExactMatch1 && (
                        <div className="pt-1 border-t border-border/50">
                          <Button
                            type="button"
                            variant="ghost"
                            className="text-xs !min-h-[32px] !py-1 !px-2.5 text-primary font-semibold"
                            onClick={() => {
                              setManualInterviewer(interviewerSearch.trim());
                              setSelectedInterviewerId("");
                              setInterviewerSearch("");
                              setError("");
                            }}
                          >
                            + Usar nome externo: "{interviewerSearch.trim()}"
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Avaliador 2 (Opcional — ideal para dupla) */}
            <div>
              <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
                2º Avaliador da Equipe (opcional — ou use backup voluntário)
              </label>

              {selectedInterviewer2 ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-light/10 p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar initials={selectedInterviewer2.initials} size="sm" className="shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-text-primary truncate">
                        {selectedInterviewer2.name}
                      </p>
                      <p className="text-[11px] text-text-secondary truncate">
                        {selectedInterviewer2.team} • {renderEvaluatorBadgeText(selectedInterviewer2.id)}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    className="shrink-0 text-xs !min-h-[34px] !py-1 !px-3"
                    onClick={() => setSelectedInterviewer2Id("")}
                  >
                    Remover
                  </Button>
                </div>
              ) : (
                <div className="rounded-xl border border-border/70 bg-background p-3 space-y-2">
                  <Input
                    type="text"
                    value={interviewer2Search}
                    onChange={(ev) => setInterviewer2Search(ev.target.value)}
                    placeholder="Buscar 2º avaliador da equipe (opcional)..."
                    className="!min-h-[40px] !py-1.5 text-xs bg-white"
                  />
                  {normalizedSearch2 && matches2.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {matches2.map((match) => {
                        const st = getEvalStatus(match.id);
                        const blocked = st.atLimit || st.conflict;
                        return (
                          <Button
                            key={match.id}
                            type="button"
                            variant={blocked ? "ghost" : "secondary"}
                            disabled={blocked}
                            className="text-xs !min-h-[34px] !py-1 !px-2.5"
                            onClick={() => {
                              setSelectedInterviewer2Id(match.id);
                              setInterviewer2Search("");
                            }}
                          >
                            + {match.name} ({st.count}/{MAX_SLOTS_PER_EVALUATOR}
                            {st.conflict ? " • ocupado" : st.atLimit ? " • limite" : ""})
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-4 mt-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={isRoomFull}>
                ✨ Abrir Horário de Entrevista
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
