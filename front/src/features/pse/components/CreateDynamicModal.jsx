import { useState, useEffect, useMemo } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../../../app/services/firebase";
import { useAuth } from "../../../app/auth/AuthContext";
import { formatEquipeDisplayName } from "../../../app/config/pseTeams";
import { isEligibleForEvaluator } from "../../../app/services/systemService";
import { getSessionPchSlotIds, listPchBySemester } from "../../../app/services/pchService";
import { findDynamicRoomTimeConflict } from "../../../app/services/dynamicService";
import {
  DEFAULT_INTERVIEW_ROOM,
  getInterviewRooms,
  isSaturdayDate,
} from "../../../app/services/interviewService";
import { Avatar } from "../../../components/ui/Avatar/Avatar";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { PchHeatmapPanel } from "./PchHeatmapPanel";

export function CreateDynamicModal({
  isOpen,
  onClose,
  onCreate,
  editingSession = null,
  onUpdate,
  onDelete = null,
  existingSessions = [],
  rooms: providedRooms = null,
  heatmapCandidates = [], // [ETAPA 06] candidatos da dinâmica para o Mapa de Calor
  pseEdition = "",
  eligibleEvaluators: providedEvaluators = null,
  pchByUserMap: providedPchMap = null,
  coverageSummary = null, // { needed, totalSeats, deficit }
}) {
  const { activeSemester } = useAuth();
  const isEditing = Boolean(editingSession);

  // [ETAPA 06] Modo do modal: 'pch' (Mapa de Calor) ou 'manual' (formulário)
  const [mode, setMode] = useState("pch");
  const [pchHint, setPchHint] = useState("");

  const [date, setDate] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFim, setHoraFim] = useState("");
  const [location, setLocation] = useState(DEFAULT_INTERVIEW_ROOM);
  const [availableSeats, setAvailableSeats] = useState("10");
  const [error, setError] = useState("");
  const [fallbackEvaluators, setFallbackEvaluators] = useState([]);
  const [fallbackPchMap, setFallbackPchMap] = useState({});
  const [fallbackRooms, setFallbackRooms] = useState([]);
  const [loadingEvaluators, setLoadingEvaluators] = useState(false);

  // Controle de confirmação de exclusão (danger) dentro de Editar Dinâmica
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletingSession, setDeletingSession] = useState(false);

  const effectiveRooms = Array.isArray(providedRooms) ? providedRooms : fallbackRooms;
  const roomSelectOptions = useMemo(() => {
    const names = Array.isArray(effectiveRooms)
      ? effectiveRooms.map((r) => (typeof r === "string" ? r : r.name)).filter(Boolean)
      : [];
    const uniqueNames = names.length > 0 ? Array.from(new Set(names)) : [DEFAULT_INTERVIEW_ROOM];
    const options = uniqueNames.map((name) => ({ value: name, label: name }));

    // Preserva salas antigas digitadas manualmente antes do CRUD ao editar
    const legacyLoc = isEditing
      ? String(editingSession?.local || editingSession?.location || "").trim()
      : "";
    if (legacyLoc && !uniqueNames.includes(legacyLoc)) {
      options.unshift({
        value: legacyLoc,
        label: `${legacyLoc} (sala anterior fora do CRUD)`,
      });
    }
    return options;
  }, [effectiveRooms, isEditing, editingSession]);

  const defaultRoomName = useMemo(() => {
    if (Array.isArray(effectiveRooms) && effectiveRooms.length > 0) {
      const def = effectiveRooms.find((r) => typeof r === "object" && r?.isDefault && r?.name);
      if (def?.name) return def.name;
      const first = effectiveRooms.find((r) => (typeof r === "string" ? r : r?.name));
      if (first) return typeof first === "string" ? first : first.name;
    }
    return DEFAULT_INTERVIEW_ROOM;
  }, [effectiveRooms]);

  // DIDÁTICO: Reaproveita salas, avaliadores e PCH já carregados na tela pai (0 leituras extras)
  // e busca como fallback apenas se o modal for aberto de forma isolada sem essas props.
  useEffect(() => {
    if (!isOpen) return;
    const hasEvaluatorsAndPch =
      Array.isArray(providedEvaluators) && providedPchMap && typeof providedPchMap === "object";
    const hasRooms = Array.isArray(providedRooms);
    if (hasEvaluatorsAndPch && hasRooms) {
      return;
    }

    const fetchMissingContext = async () => {
      if (!hasEvaluatorsAndPch) setLoadingEvaluators(true);
      try {
        const evalQ = query(
          collection(db, "users"),
          where("cargo", "in", ["gestor", "avaliador", "admin", "lider", "membro"])
        );
        const targetSemester = activeSemester || pseEdition;
        const [snap, pchMapData, roomsData] = await Promise.all([
          !hasEvaluatorsAndPch ? getDocs(evalQ) : Promise.resolve(null),
          !hasEvaluatorsAndPch && targetSemester
            ? listPchBySemester(targetSemester).catch(() => ({}))
            : Promise.resolve(null),
          !hasRooms ? getInterviewRooms().catch(() => []) : Promise.resolve(null),
        ]);

        if (roomsData) {
          setFallbackRooms(roomsData);
        }

        if (!hasEvaluatorsAndPch && snap) {
          const loadedEvaluators = snap.docs
            .filter((d) => {
              const data = d.data();
              if (data.status === "inativo") return false;
              return isEligibleForEvaluator(data.semestreIngresso, activeSemester, data.cargo);
            })
            .map((d) => {
              const data = d.data();
              const nome = data.nome || data.name || "Avaliador";
              const rawTeam = (data.equipes ?? [])[0];
              return {
                id: d.id,
                name: nome,
                initials: nome.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase(),
                team: rawTeam ? formatEquipeDisplayName(rawTeam) : "Ramo IEEE",
                role: data.cargo,
              };
            });

          setFallbackEvaluators(loadedEvaluators);
          setFallbackPchMap(pchMapData && typeof pchMapData === "object" ? pchMapData : {});
        }
      } catch (_err) {
        // fallback seguro
      } finally {
        if (!hasEvaluatorsAndPch) setLoadingEvaluators(false);
      }
    };
    fetchMissingContext();
  }, [isOpen, providedEvaluators, providedPchMap, providedRooms, activeSemester, pseEdition]);

  // DIDÁTICO: Quando o modal abre em modo de edição, converte DD/MM/AAAA para AAAA-MM-DD
  // (formato exigido pelo input HTML type="date") e pré-preenche os dados atuais da sessão.
  // Quando abre em modo de criação (editingSession === null), limpa todos os campos.
  useEffect(() => {
    if (!isOpen) return;
    setError("");
    setPchHint("");
    setConfirmingDelete(false);
    setDeletingSession(false);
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
      setLocation(editingSession.local || editingSession.location || defaultRoomName);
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
      setLocation(defaultRoomName);
      setAvailableSeats("10");
    }
  }, [isOpen, editingSession, defaultRoomName]);

  if (!isOpen) return null;

  // DIDÁTICO: Cruza a data e o intervalo informados no formulário com a PCH da banca em tempo real
  const evaluatorsList = Array.isArray(providedEvaluators) ? providedEvaluators : fallbackEvaluators;
  const pchMap = providedPchMap && typeof providedPchMap === "object" ? providedPchMap : fallbackPchMap;
  const hasValidSchedule = Boolean(date && horaInicio && horaFim && horaFim > horaInicio);
  const sessionPchSlots = hasValidSchedule
    ? getSessionPchSlotIds({ date, horaInicio, horaFim })
    : [];
  const syncedPchEvaluators =
    hasValidSchedule && sessionPchSlots.length > 0
      ? evaluatorsList
          .filter((ev) => {
            const userSlots = pchMap[ev.id] || [];
            return sessionPchSlots.some((slot) => userSlots.includes(slot));
          })
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];

  // [ETAPA 06] Recebe a sugestão do Mapa de Calor e pré-preenche o formulário (tudo editável)
  const handleUsePchSlot = (suggestion) => {
    setDate(suggestion.date);
    setHoraInicio(suggestion.horaInicio);
    setHoraFim(suggestion.horaFim);
    setLocation((prev) =>
      roomSelectOptions.some((o) => o.value === prev) ? prev : defaultRoomName
    );
    setAvailableSeats(String(suggestion.suggestedSeats));
    setPchHint(
      `✨ Horário sugerido pela PCH aplicado (${suggestion.horaInicio}–${suggestion.horaFim}). Confira os avaliadores sincronizados abaixo, escolha a sala e confirme.`
    );
    setMode("manual");
  };

  // Trava: no máximo 1 dinâmica em grupo por sala no mesmo dia e horário
  const conflictingDynamicSession =
    date && horaInicio && horaFim && horaFim > horaInicio && location
      ? findDynamicRoomTimeConflict(
          existingSessions,
          date,
          horaInicio,
          horaFim,
          location,
          editingSession?.id || null
        )
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!date || !horaInicio || !horaFim || !location) {
      setError("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    if (isSaturdayDate(date)) {
      setError("Dinâmicas em grupo não podem ser marcadas aos sábados (escolha de segunda a sexta).");
      return;
    }

    if (horaFim <= horaInicio) {
      setError("A hora de término deve ser posterior à hora de início.");
      return;
    }

    if (conflictingDynamicSession) {
      setError(
        `A sala "${location}" já está reservada para outra dinâmica neste mesmo dia e horário (${conflictingDynamicSession.date} • ${conflictingDynamicSession.time || `${conflictingDynamicSession.horaInicio} - ${conflictingDynamicSession.horaFim}`}). Escolha outra sala ou outro horário.`
      );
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
        maxLimit: parsedSeats,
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
        maxLimit: parsedSeats,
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
    setLocation(defaultRoomName);
    setAvailableSeats("10");
    onClose();
  };

  const handleConfirmDeleteSession = async () => {
    if (!isEditing || !onDelete || deletingSession) return;
    setDeletingSession(true);
    setError("");
    try {
      await onDelete(editingSession);
      setConfirmingDelete(false);
    } catch (err) {
      setError(err?.message || "Erro ao excluir esta dinâmica. Tente novamente.");
    } finally {
      setDeletingSession(false);
    }
  };

  const enrolledTraineesInEditing = Number(
    editingSession?.totalCandidates ?? editingSession?.inscritosCount ?? 0
  );
  const isEditingInProgress = editingSession?.status === "em_andamento";

  const minAllowedSeats = isEditing
    ? Math.max(1, enrolledTraineesInEditing)
    : 1;

  // DIDÁTICO: Decrementador ao vivo de vagas vs. trainees na etapa (funciona em Criar e Editar)
  const totalNeeded = Number(coverageSummary?.needed ?? 0);
  const missedPendingCount = Number(coverageSummary?.missedPending ?? 0);
  const currentEditingOriginalSeats = isEditing
    ? Number(editingSession?.maxLimit ?? editingSession?.maxVagas ?? editingSession?.availableSeats ?? 0)
    : 0;
  const otherSessionsSeats = Math.max(
    0,
    Number(coverageSummary?.totalSeats ?? 0) - currentEditingOriginalSeats
  );
  const remainingBeforeThis = Math.max(0, totalNeeded - otherSessionsSeats);
  const typedSeats = Math.max(0, Number(availableSeats) || 0);
  const projectedTotalSeats = otherSessionsSeats + typedSeats;
  const projectedRemaining = Math.max(0, totalNeeded - projectedTotalSeats);
  const projectedExtra = Math.max(0, projectedTotalSeats - totalNeeded);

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

        {/* Resumo de cobertura de vagas da dinâmica */}
        {coverageSummary && !isEditing && (
          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              coverageSummary.deficit > 0
                ? "border-warning/50 bg-warning-light/30 text-text-primary"
                : "border-success/40 bg-success-light/25 text-success"
            }`}
          >
            <span>
              {coverageSummary.deficit > 0 ? (
                <>
                  ⚠️ <strong>Faltam {coverageSummary.deficit} vaga(s):</strong>{" "}
                  {coverageSummary.totalSeats} criadas para {coverageSummary.needed} trainee(s).
                </>
              ) : (
                <>
                  ✅ <strong>Cobertura completa:</strong> {coverageSummary.totalSeats} vaga(s) para{" "}
                  {coverageSummary.needed} trainee(s).
                </>
              )}
            </span>
            {coverageSummary.deficit > 0 && mode === "manual" && (
              <button
                type="button"
                onClick={() => setAvailableSeats(String(coverageSummary.deficit))}
                className="rounded-lg bg-white border border-warning/50 px-2.5 py-1 text-[11px] font-bold text-text-primary hover:bg-warning-light/40 cursor-pointer"
              >
                Usar {coverageSummary.deficit} vagas
              </button>
            )}
          </div>
        )}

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
              excludeDays={['sab']}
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

          {/* Local / Sala (puxado do CRUD de Salas /admin/salas) */}
          <div>
            <label className="block text-xs font-semibold uppercase text-text-secondary mb-1.5">
              Local / Sala *
            </label>
            <Select
              placeholder=""
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setError("");
              }}
              options={roomSelectOptions}
            />
            {conflictingDynamicSession ? (
              <p className="mt-1.5 text-[11px] font-bold text-error">
                ⚠️ Conflito: já existe outra dinâmica marcada em &ldquo;{location}&rdquo; neste mesmo dia e horário ({conflictingDynamicSession.time || `${conflictingDynamicSession.horaInicio} - ${conflictingDynamicSession.horaFim}`}).
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-text-secondary">
                Salas puxadas do cadastro oficial (Admin → Salas). Máximo 1 dinâmica por sala/horário.
              </p>
            )}
          </div>

          {/* Limite de Vagas + Decrementador ao Vivo (Criar e Editar) */}
          <div className="flex flex-col gap-2">
            <label className="block text-xs font-semibold uppercase text-text-secondary">
              Limite de Vagas *
            </label>
            <Input
              type="number"
              min={minAllowedSeats}
              value={availableSeats}
              onChange={(e) => setAvailableSeats(e.target.value)}
              required
            />

            {coverageSummary && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-col gap-1.5 ${
                  projectedRemaining > 0
                    ? "border-warning/50 bg-warning-light/25 text-text-primary"
                    : "border-success/40 bg-success-light/20 text-emerald-900"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-text-secondary">
                    Trainees na etapa: <strong className="text-text-primary">{totalNeeded}</strong> •{" "}
                    Outras sessões: <strong className="text-text-primary">{otherSessionsSeats}</strong> vaga(s)
                    {missedPendingCount > 0 && (
                      <>
                        {" "}• <strong className="text-warning-dark">{missedPendingCount} faltoso(s)</strong>
                      </>
                    )}
                  </span>

                  {remainingBeforeThis >= minAllowedSeats && typedSeats !== remainingBeforeThis && (
                    <button
                      type="button"
                      onClick={() => setAvailableSeats(String(remainingBeforeThis))}
                      className="rounded-lg border border-primary/30 bg-white px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary-light/40 cursor-pointer"
                    >
                      Usar restante ({remainingBeforeThis} vagas)
                    </button>
                  )}
                </div>

                <p className="font-bold">
                  {totalNeeded === 0
                    ? "Nenhum trainee ativo aguardando dinâmica neste momento."
                    : projectedRemaining > 0
                      ? `Faltam alocar ${projectedRemaining} vaga(s) para cobrir os ${totalNeeded} trainees.`
                      : projectedExtra === 0
                        ? `Conta exata: 0 restantes (100% dos ${totalNeeded} trainees cobertos).`
                        : `Todos os ${totalNeeded} trainees cobertos (+${projectedExtra} vaga(s) de folga).`}
                </p>
              </div>
            )}
          </div>

          {/* Possíveis Avaliadores Sincronizados pela PCH */}
          <div className="rounded-xl border border-border/70 bg-background p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase text-text-secondary">
                Possíveis Avaliadores na PCH
              </span>
              {hasValidSchedule && sessionPchSlots.length > 0 && (
                <Badge variant={syncedPchEvaluators.length > 0 ? "info" : "warning"}>
                  {loadingEvaluators
                    ? "Carregando..."
                    : `${syncedPchEvaluators.length} sincronizado(s)`}
                </Badge>
              )}
            </div>

            {!hasValidSchedule ? (
              <p className="text-[11px] text-text-secondary">
                Informe a data e os horários de início e término acima para listar os avaliadores livres na PCH neste período.
              </p>
            ) : loadingEvaluators ? (
              <p className="text-[11px] text-text-secondary animate-pulse">
                Verificando disponibilidade na PCH...
              </p>
            ) : sessionPchSlots.length === 0 ? (
              <p className="text-[11px] text-text-secondary">
                Domingos não entram na grade semanal da PCH (integrantes aptos ainda podem participar manualmente).
              </p>
            ) : syncedPchEvaluators.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
                  {syncedPchEvaluators.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center gap-2 rounded-xl border border-border/70 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <Avatar
                        initials={ev.initials}
                        size="sm"
                        className="!h-7 !w-7 !text-[11px] shrink-0"
                      />
                      <div className="min-w-0 leading-tight">
                        <p className="font-bold text-text-primary truncate max-w-[160px]">
                          {ev.name}
                        </p>
                        <p className="text-[10px] text-text-secondary truncate">
                          {ev.team}{ev.role ? ` • ${ev.role}` : ""}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-text-muted">
                  O Líder da Banca é escolhido ao vivo na sala; estes avaliadores receberão o selo "Seu horário na PCH".
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-text-secondary">
                Nenhum avaliador apto está livre na PCH neste horário (membros fora da PCH ainda poderão confirmar participação depois).
              </p>
            )}
          </div>

          {/* Zona de Perigo (Confirmação de Exclusão dentro de Editar Dinâmica) */}
          {isEditing && typeof onDelete === "function" && confirmingDelete && (
            <div className="rounded-2xl border-2 border-error/60 bg-error-light/30 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-error">
                  Confirmar Exclusão da Dinâmica?
                </h4>
                <Badge variant={enrolledTraineesInEditing > 0 ? "danger" : "warning"}>
                  {enrolledTraineesInEditing > 0
                    ? `${enrolledTraineesInEditing} trainee(s) confirmado(s)`
                    : "Nenhum trainee confirmado"}
                </Badge>
              </div>

              {enrolledTraineesInEditing > 0 ? (
                <p className="text-xs text-text-primary leading-relaxed">
                  <strong>Atenção:</strong> existem{" "}
                  <strong className="text-error">
                    {enrolledTraineesInEditing}{" "}
                    {enrolledTraineesInEditing === 1
                      ? "trainee confirmado"
                      : "trainees confirmados"}
                  </strong>{" "}
                  nesta dinâmica. Ao apagar esta sessão, o agendamento deles será removido, eles
                  ficarão sem horário marcado e serão <strong>notificados automaticamente</strong>{" "}
                  para escolherem outro dia disponível.
                </p>
              ) : (
                <p className="text-xs text-text-primary leading-relaxed">
                  Não há nenhum trainee confirmado/inscrito nesta dinâmica até o momento. Ao
                  confirmar, este horário será apagado permanentemente.
                </p>
              )}

              {isEditingInProgress && (
                <p className="text-xs font-bold text-error">
                  Aviso: esta dinâmica já está marcada como Em Andamento ao vivo. Exclua apenas se tiver certeza de que deseja descartar os registros dela.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-error/25 pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={deletingSession}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Voltar
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={deletingSession}
                  onClick={handleConfirmDeleteSession}
                >
                  {deletingSession ? "Excluindo..." : "Confirmar Exclusão Definitiva"}
                </Button>
              </div>
            </div>
          )}

          {/* Botões */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4 mt-2">
            {isEditing && typeof onDelete === "function" && !confirmingDelete ? (
              <Button
                type="button"
                variant="danger"
                disabled={deletingSession || editingSession?.status === "concluida"}
                onClick={() => setConfirmingDelete(true)}
              >
                Excluir Dinâmica
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-3 ml-auto">
              <Button type="button" variant="ghost" disabled={deletingSession} onClick={onClose}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={deletingSession || Boolean(conflictingDynamicSession)}
              >
                {isEditing ? "Salvar Alterações" : "✨ Criar Sessão de Dinâmica"}
              </Button>
            </div>
          </div>

        </form>
        )}

      </div>
    </div>
  );
}
