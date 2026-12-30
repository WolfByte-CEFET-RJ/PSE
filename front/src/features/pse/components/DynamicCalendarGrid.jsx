import { useState, useEffect, useMemo } from "react";
import { normalizeDateKey } from "../../../app/services/interviewService";
import { getSessionPchSlotIds } from "../../../app/services/pchService";
import { ROLES } from "../../../app/auth/roles";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { Modal } from "../../../components/ui/Modal/Modal";

// DIDÁTICO: Horas-base exibidas na grade semanal (08h até 21h).
// Caso exista alguma sessão fora dessa faixa, ela será adicionada dinamicamente.
const BASE_HOURS = Array.from({ length: 14 }, (_, i) => String(i + 8).padStart(2, "0"));
const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// DIDÁTICO: Padroniza a exibição das salas no formato "Sala: NOME DA SALA"
// sem duplicar caso o texto já comece com "Sala:".
export function formatDynamicRoomLabel(roomName) {
  const clean = String(roomName || "Local a definir").trim();
  if (/^sala\s*:/i.test(clean)) return clean;
  return `Sala: ${clean}`;
}

// DIDÁTICO: Extrai a hora cheia inicial (ex.: "14:30" -> "14") para posicionar a sessão na linha certa.
function extractStartHour(session) {
  let start = String(session?.horaInicio || "").trim();
  if (!start && typeof session?.time === "string") {
    start = session.time.split(/\s*-\s*/)[0]?.trim() || "";
  }
  const match = start.match(/^(\d{1,2})/);
  return match ? String(match[1]).padStart(2, "0") : "08";
}

function formatTimeRange(session) {
  if (session?.horaInicio && session?.horaFim) {
    return `${session.horaInicio} - ${session.horaFim}`;
  }
  return session?.time || "Horário a definir";
}

// DIDÁTICO: Converte uma data ISO ("AAAA-MM-DD") para a segunda-feira daquela mesma semana.
function getMondayIso(dateIso) {
  const [y, m, d] = String(dateIso).split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0=Dom, 1=Seg ... 6=Sáb
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return toIsoDate(dt);
}

function toIsoDate(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildDayInfo(dateIso) {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const weekdayLabel = WEEKDAY_SHORT[dt.getDay()] || "";
  const dateBr = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
  return {
    dateIso,
    dateBr,
    shortLabel: `${weekdayLabel} ${dateBr.slice(0, 5)}`,
    weekdayLabel,
  };
}

// DIDÁTICO: Monta os 5 dias úteis (Seg–Sex) a partir da segunda-feira informada.
// Se existir alguma sessão legada fora de Seg–Sex naquela semana (ex.: sábado antigo),
// inclui esse dia ordenado para nenhuma sessão ficar escondida do calendário.
function buildWeekDaysFromMonday(mondayIso, extraIsosInWeek = []) {
  const [y, m, d] = mondayIso.split("-").map(Number);
  const daysByIso = new Map();

  for (let i = 0; i < 5; i += 1) {
    const dt = new Date(y, m - 1, d + i);
    const iso = toIsoDate(dt);
    daysByIso.set(iso, buildDayInfo(iso));
  }

  extraIsosInWeek.forEach((iso) => {
    if (!daysByIso.has(iso) && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      daysByIso.set(iso, buildDayInfo(iso));
    }
  });

  return Array.from(daysByIso.values()).sort((a, b) => a.dateIso.localeCompare(b.dateIso));
}

function diffDaysIso(startIso, endIso) {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const startMs = new Date(sy, sm - 1, sd).getTime();
  const endMs = new Date(ey, em - 1, ed).getTime();
  return Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
}

function addDaysIso(dateIso, days) {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return toIsoDate(dt);
}

// DIDÁTICO: Alternador em formato de pílula reutilizado tanto pelo Trainee quanto pela Banca/Gestão.
export function DynamicViewModeToggle({ viewMode, onChange }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-surface-muted/80 p-1 self-start sm:self-auto shrink-0">
      <button
        type="button"
        onClick={() => onChange("calendario")}
        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
          viewMode === "calendario"
            ? "bg-white text-primary shadow-xs"
            : "text-text-secondary hover:text-text-primary"
        }`}
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
        <span>📅 Calendário</span>
      </button>
      <button
        type="button"
        onClick={() => onChange("lista")}
        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
          viewMode === "lista"
            ? "bg-white text-primary shadow-xs"
            : "text-text-secondary hover:text-text-primary"
        }`}
      >
        🗂️ Lista
      </button>
    </div>
  );
}

/**
 * DIDÁTICO: Grade semanal reutilizável para Dinâmica em Grupo.
 * - mode="trainee": exibe vagas, sala e status do próprio agendamento (sem expor avaliadores ou outros candidatos).
 * - mode="staff": exibe inscritos, sala, status da banca/PCH e abre modal rápido com todas as ações de gestão.
 */
export function DynamicCalendarGrid({
  mode = "trainee",
  sessions = [],
  // Props exclusivas do modo "trainee"
  bookingStatus = "nao_agendado",
  confirmedSlotId = null,
  pendingReschedule = null,
  hasCompletedDynamic = false,
  hasMissedDynamic = false,
  onConfirmPresence = null,
  onRequestReschedule = null,
  // Props exclusivas do modo "staff"
  currentUserId = null,
  currentUserRole = null,
  myPchSlots = [],
  eligibleEvaluators = [],
  pchByUserMap = {},
  canManage = false,
  evaluatorActionLoadingId = null,
  onJoinAsEvaluator = null,
  onLeaveAsEvaluator = null,
  onOpenSessionDetails = null,
  onEditSession = null,
  onEnterSession = null,
}) {
  const [weekIndex, setWeekIndex] = useState(0);
  const [hasAutoPositioned, setHasAutoPositioned] = useState(false);
  // DIDÁTICO: Guardamos apenas a chave do bloco (data + hora) para que o modal sempre leia
  // os dados ao vivo vindos de `sessions` (atualizados via onSnapshot).
  const [selectedBlockKey, setSelectedBlockKey] = useState(null);

  const safeMyPchSlots = Array.isArray(myPchSlots) ? myPchSlots : [];

  // DIDÁTICO: Garante que 100% das sessões apareçam mesmo se alguma começar antes das 08h ou após as 21h.
  const calendarHours = useMemo(() => {
    const hourSet = new Set(BASE_HOURS);
    sessions.forEach((sess) => {
      const hh = extractStartHour(sess);
      if (hh) hourSet.add(hh);
    });
    return Array.from(hourSet).sort((a, b) => Number(a) - Number(b));
  }, [sessions]);

  // DIDÁTICO: Agrupa as sessões em semanas (Seg–Sex).
  // Se o intervalo entre a primeira e a última semana for de até 8 semanas (<= 56 dias),
  // mostramos também as semanas intermediárias; se for maior, listamos apenas as semanas com sessão.
  const weeks = useMemo(() => {
    const sessionIsos = sessions
      .map((s) => normalizeDateKey(s.date || s.data || s.dateIso))
      .filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso))
      .sort((a, b) => a.localeCompare(b));

    if (sessionIsos.length === 0) {
      const currentMonday = getMondayIso(toIsoDate(new Date()));
      return [{ mondayIso: currentMonday, days: buildWeekDaysFromMonday(currentMonday) }];
    }

    const extrasByMonday = new Map();
    const mondaySet = new Set();

    sessionIsos.forEach((iso) => {
      const monday = getMondayIso(iso);
      mondaySet.add(monday);
      if (!extrasByMonday.has(monday)) extrasByMonday.set(monday, []);
      extrasByMonday.get(monday).push(iso);
    });

    const sortedMondays = Array.from(mondaySet).sort((a, b) => a.localeCompare(b));
    const firstMonday = sortedMondays[0];
    const lastMonday = sortedMondays[sortedMondays.length - 1];
    const spanDays = diffDaysIso(firstMonday, lastMonday);

    const finalMondays = [];
    if (spanDays <= 56) {
      let cursor = firstMonday;
      while (cursor <= lastMonday) {
        finalMondays.push(cursor);
        cursor = addDaysIso(cursor, 7);
      }
    } else {
      finalMondays.push(...sortedMondays);
    }

    return finalMondays.map((mondayIso) => ({
      mondayIso,
      days: buildWeekDaysFromMonday(mondayIso, extrasByMonday.get(mondayIso) || []),
    }));
  }, [sessions]);

  // DIDÁTICO: Posiciona automaticamente o calendário na semana mais relevante na primeira carga.
  useEffect(() => {
    if (sessions.length === 0 || weeks.length === 0 || hasAutoPositioned) return;

    let targetSession = null;
    if (mode === "trainee") {
      if (confirmedSlotId) {
        targetSession = sessions.find((s) => s.id === confirmedSlotId) || null;
      }
      if (!targetSession && pendingReschedule?.newSlot?.id) {
        targetSession = sessions.find((s) => s.id === pendingReschedule.newSlot.id) || null;
      }
      if (!targetSession) {
        targetSession =
          sessions
            .filter((s) => s.status !== "concluida" && s.currentStep !== "concluido" && !s.isEsgotado)
            .sort((a, b) =>
              normalizeDateKey(a.date || a.data || a.dateIso).localeCompare(
                normalizeDateKey(b.date || b.data || b.dateIso)
              )
            )[0] || null;
      }
    } else {
      targetSession =
        sessions
          .filter((s) => s.status !== "concluida")
          .sort((a, b) =>
            normalizeDateKey(a.date || a.data || a.dateIso).localeCompare(
              normalizeDateKey(b.date || b.data || b.dateIso)
            )
          )[0] || null;
    }

    if (!targetSession) {
      targetSession =
        [...sessions].sort((a, b) =>
          normalizeDateKey(a.date || a.data || a.dateIso).localeCompare(
            normalizeDateKey(b.date || b.data || b.dateIso)
          )
        )[0] || null;
    }

    if (targetSession) {
      const targetIso = normalizeDateKey(
        targetSession.date || targetSession.data || targetSession.dateIso
      );
      if (/^\d{4}-\d{2}-\d{2}$/.test(targetIso)) {
        const targetMonday = getMondayIso(targetIso);
        const foundIdx = weeks.findIndex((w) => w.mondayIso === targetMonday);
        if (foundIdx >= 0) setWeekIndex(foundIdx);
      }
    }

    setHasAutoPositioned(true);
  }, [sessions, weeks, hasAutoPositioned, mode, confirmedSlotId, pendingReschedule]);

  const safeWeekIndex = Math.min(weekIndex, Math.max(0, weeks.length - 1));
  const visibleWeek = weeks[safeWeekIndex] || { days: [] };

  // DIDÁTICO: Resumo exibido no topo do card (respeitando privacidade LGPD no modo trainee).
  const openSessions = sessions.filter(
    (s) => s.status !== "concluida" && s.currentStep !== "concluido"
  );
  const totalOpenSeats = openSessions.reduce(
    (sum, s) => sum + Number(s.vagasRestantes ?? 0),
    0
  );
  const liveSessionsCount = sessions.filter((s) => s.status === "em_andamento").length;

  // Sessões pertencentes ao bloco aberto no modal (atualizadas em tempo real)
  const selectedBlockSessions = useMemo(() => {
    if (!selectedBlockKey) return [];
    return sessions.filter(
      (s) =>
        normalizeDateKey(s.date || s.data || s.dateIso) === selectedBlockKey.dateIso &&
        extractStartHour(s) === selectedBlockKey.hour
    );
  }, [selectedBlockKey, sessions]);

  return (
    <>
      <Card className="p-5 flex flex-col gap-4">
        {/* Cabeçalho da Grade Semanal */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-base font-bold text-text-primary">
                {mode === "trainee"
                  ? "Calendário da Dinâmica em Grupo"
                  : "Grade Semanal de Dinâmicas"}
              </h4>
              <Badge variant="success">● Ao vivo</Badge>
            </div>
            <p className="text-[11px] text-text-secondary mt-0.5">
              {mode === "trainee" ? (
                <>
                  <strong className="text-primary">{totalOpenSeats} vaga(s) aberta(s)</strong> em{" "}
                  <strong>{openSessions.length} sessão(ões)</strong> — clique em um horário para
                  confirmar presença ou ver detalhes.
                </>
              ) : (
                <>
                  <strong>{sessions.length} sessão(ões)</strong> cadastrada(s)
                  {openSessions.length > 0 && ` • ${openSessions.length} em aberto`}
                  {liveSessionsCount > 0 && (
                    <>
                      {" "}• <strong className="text-primary">{liveSessionsCount} ao vivo</strong>
                    </>
                  )}{" "}
                  — clique em um horário para gerenciar, confirmar banca ou acessar a sala.
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="secondary"
              disabled={safeWeekIndex === 0}
              className="text-xs !min-h-[34px] !py-1 !px-2.5"
              onClick={() => setWeekIndex((w) => Math.max(0, w - 1))}
            >
              ‹ Semana
            </Button>
            <span className="text-xs font-bold text-text-secondary px-1">
              {safeWeekIndex + 1}/{Math.max(1, weeks.length)}
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={safeWeekIndex >= weeks.length - 1}
              className="text-xs !min-h-[34px] !py-1 !px-2.5"
              onClick={() => setWeekIndex((w) => Math.min(weeks.length - 1, w + 1))}
            >
              Semana ›
            </Button>
          </div>
        </div>

        {/* Tabela da Grade Semanal */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-separate border-spacing-1.5 text-xs">
            <thead>
              <tr>
                <th className="w-16 text-center text-[11px] font-bold uppercase text-text-secondary px-2 py-1">
                  Hora
                </th>
                {visibleWeek.days.map((d) => {
                  const daySessions = sessions.filter(
                    (s) => normalizeDateKey(s.date || s.data || s.dateIso) === d.dateIso
                  );
                  const dayOpenSeats = daySessions
                    .filter((s) => s.status !== "concluida" && s.currentStep !== "concluido")
                    .reduce((sum, s) => sum + Number(s.vagasRestantes ?? 0), 0);

                  return (
                    <th
                      key={d.dateIso}
                      className="rounded-lg bg-surface-muted/70 px-2 py-2 text-center font-bold text-text-primary"
                    >
                      <span>{d.shortLabel}</span>
                      {mode === "trainee" ? (
                        <span
                          className={`block text-[10px] font-semibold mt-0.5 ${
                            dayOpenSeats > 0 ? "text-primary" : "text-text-muted"
                          }`}
                        >
                          {dayOpenSeats} {dayOpenSeats === 1 ? "vaga" : "vagas"}
                        </span>
                      ) : (
                        <span
                          className={`block text-[10px] font-semibold mt-0.5 ${
                            daySessions.length > 0 ? "text-primary" : "text-text-muted"
                          }`}
                        >
                          {daySessions.length} {daySessions.length === 1 ? "sessão" : "sessões"}
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {calendarHours.map((hour) => {
                const horaLabel = `${hour}:00`;
                return (
                  <tr key={hour}>
                    <td className="font-bold text-text-secondary px-2 whitespace-nowrap align-middle text-center">
                      {horaLabel}
                    </td>

                    {visibleWeek.days.map((d) => {
                      const sessionsInCell = sessions.filter(
                        (s) =>
                          normalizeDateKey(s.date || s.data || s.dateIso) === d.dateIso &&
                          extractStartHour(s) === hour
                      );

                      if (sessionsInCell.length === 0) {
                        return (
                          <td key={d.dateIso}>
                            <div className="flex min-h-[54px] items-center justify-center rounded-xl border border-border/50 bg-background/60 text-[11px] text-text-muted">
                              —
                            </div>
                          </td>
                        );
                      }

                      const openBlockModal = () =>
                        setSelectedBlockKey({
                          dateIso: d.dateIso,
                          dateBr: d.dateBr,
                          shortLabel: d.shortLabel,
                          hour,
                        });

                      // ─── MODO TRAINEE (LGPD: nunca exibe nomes de avaliadores ou outros trainees) ───
                      if (mode === "trainee") {
                        const myConfirmedInCell = sessionsInCell.find(
                          (s) => s.id === confirmedSlotId && bookingStatus === "confirmado"
                        );
                        const myRequestedInCell = sessionsInCell.find(
                          (s) =>
                            s.id === pendingReschedule?.newSlot?.id &&
                            bookingStatus === "aguardando_gestor"
                        );
                        const openWithSeats = sessionsInCell.filter(
                          (s) =>
                            s.status !== "concluida" &&
                            s.currentStep !== "concluido" &&
                            !s.isEsgotado
                        );

                        if (myConfirmedInCell) {
                          return (
                            <td key={d.dateIso} className="align-top">
                              <button
                                type="button"
                                onClick={openBlockModal}
                                className={`flex min-h-[58px] w-full flex-col items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-center transition cursor-pointer hover:shadow-sm ${
                                  hasMissedDynamic
                                    ? "border-warning bg-warning-light/35 text-text-primary hover:border-warning"
                                    : "border-emerald-400 bg-emerald-50/80 text-emerald-900 hover:border-emerald-500"
                                }`}
                              >
                                <span
                                  className={`text-[10px] font-extrabold ${
                                    hasMissedDynamic ? "text-warning-dark" : "text-emerald-900"
                                  }`}
                                >
                                  {hasMissedDynamic
                                    ? "Falta Registrada"
                                    : hasCompletedDynamic
                                      ? "Concluída"
                                      : "Seu Horário"}
                                </span>
                                <p
                                  className={`truncate text-[10px] leading-tight w-full ${
                                    hasMissedDynamic ? "text-text-secondary" : "text-emerald-800"
                                  }`}
                                >
                                  {formatDynamicRoomLabel(myConfirmedInCell.local)}
                                </p>
                              </button>
                            </td>
                          );
                        }

                        if (myRequestedInCell) {
                          return (
                            <td key={d.dateIso} className="align-top">
                              <button
                                type="button"
                                onClick={openBlockModal}
                                className="flex min-h-[58px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-warning bg-warning-light/35 px-2.5 py-2 text-center text-text-primary transition cursor-pointer hover:shadow-sm"
                              >
                                <span className="text-[10px] font-extrabold text-warning-dark">
                                  Solicitado
                                </span>
                                <p className="truncate text-[10px] leading-tight text-text-secondary w-full">
                                  Em análise
                                </p>
                              </button>
                            </td>
                          );
                        }

                        if (openWithSeats.length > 0) {
                          const cellOpenSeats = openWithSeats.reduce(
                            (sum, s) => sum + Number(s.vagasRestantes ?? 0),
                            0
                          );
                          const isSingleOpen =
                            sessionsInCell.length === 1 && openWithSeats.length === 1;
                          const singleSlot = openWithSeats[0];

                          const handleCellClick = () => {
                            // DIDÁTICO: Se o trainee ainda não agendou e há apenas 1 sala nesse horário,
                            // já abre direto o modal de confirmação em 1 clique.
                            if (bookingStatus === "nao_agendado" && isSingleOpen && onConfirmPresence) {
                              onConfirmPresence(singleSlot);
                              return;
                            }
                            openBlockModal();
                          };

                          return (
                            <td key={d.dateIso} className="align-top">
                              <button
                                type="button"
                                onClick={handleCellClick}
                                className="flex min-h-[58px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-primary/35 bg-background px-2.5 py-2 text-center text-text-primary transition cursor-pointer hover:border-primary hover:bg-primary-light/20 hover:shadow-sm"
                              >
                                {sessionsInCell.length === 1 ? (
                                  <>
                                    <span className="text-[10px] font-extrabold text-primary">
                                      Restam {singleSlot.vagasRestantes} de {singleSlot.maxVagas}
                                    </span>
                                    <p className="truncate text-[10px] leading-tight text-text-secondary w-full">
                                      {formatDynamicRoomLabel(singleSlot.local)}
                                    </p>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-[10px] font-extrabold text-primary">
                                      {cellOpenSeats} vagas ({openWithSeats.length} salas)
                                    </span>
                                    <p className="truncate text-[10px] leading-tight text-text-secondary w-full">
                                      Clique p/ ver salas
                                    </p>
                                  </>
                                )}
                              </button>
                            </td>
                          );
                        }

                        // Apenas sessões encerradas ou esgotadas neste horário
                        const allConcluded = sessionsInCell.every(
                          (s) => s.status === "concluida" || s.currentStep === "concluido"
                        );
                        return (
                          <td key={d.dateIso} className="align-top">
                            <button
                              type="button"
                              onClick={openBlockModal}
                              className="flex min-h-[58px] w-full flex-col items-center justify-center gap-1 rounded-xl border border-border/50 bg-surface-muted/60 px-2.5 py-2 text-center text-text-muted transition cursor-pointer hover:border-border"
                            >
                              <span className="text-[10px] font-bold">
                                {allConcluded ? "Sessão Encerrada" : "Vagas Esgotadas"}
                              </span>
                              <p className="truncate text-[10px] leading-tight w-full">
                                {sessionsInCell.length === 1
                                  ? formatDynamicRoomLabel(sessionsInCell[0].local)
                                  : `${sessionsInCell.length} salas`}
                              </p>
                            </button>
                          </td>
                        );
                      }

                      // ─── MODO STAFF (Avaliadores, Líderes, Gestores e Admins) ───
                      const hasLive = sessionsInCell.some((s) => s.status === "em_andamento");
                      const hasLeaderOrConfirmed = sessionsInCell.some((s) => {
                        const isLeader = Boolean(currentUserId && s.liderBancaId === currentUserId);
                        const isConfirmed = Boolean(
                          s.myEvalAtt &&
                            (s.myEvalAtt.confirmadoPrevia === true || s.myEvalAtt.presente === true)
                        );
                        return isLeader || isConfirmed;
                      });
                      const hasPchMatch = sessionsInCell.some((s) => {
                        if (s.status === "concluida") return false;
                        return getSessionPchSlotIds(s).some((slotId) =>
                          safeMyPchSlots.includes(slotId)
                        );
                      });
                      const allConcluded = sessionsInCell.every((s) => s.status === "concluida");

                      const totalEnrolled = sessionsInCell.reduce(
                        (sum, s) => sum + Number(s.totalCandidates ?? 0),
                        0
                      );
                      const totalMax = sessionsInCell.reduce(
                        (sum, s) =>
                          sum + Number(s.maxLimit ?? s.maxVagas ?? s.availableSeats ?? 10),
                        0
                      );

                      let cellClasses =
                        "border-primary/35 bg-background text-text-primary hover:border-primary hover:bg-primary-light/20";
                      let titleClasses = "text-primary";
                      let statusTag = "";

                      if (hasLive) {
                        cellClasses =
                          "border-primary bg-primary-light/35 text-primary hover:shadow-sm";
                        titleClasses = "text-primary";
                        statusTag = "Ao Vivo";
                      } else if (hasLeaderOrConfirmed) {
                        cellClasses =
                          "border-emerald-400 bg-emerald-50/80 text-emerald-900 hover:border-emerald-500";
                        titleClasses = "text-emerald-900";
                        const isLeaderAny = sessionsInCell.some(
                          (s) => currentUserId && s.liderBancaId === currentUserId
                        );
                        statusTag = isLeaderAny ? "Líder" : "Na Banca";
                      } else if (hasPchMatch) {
                        cellClasses =
                          "border-amber-300 bg-amber-50/70 text-amber-900 hover:border-amber-400";
                        titleClasses = "text-amber-900";
                        statusTag = "PCH";
                      } else if (allConcluded) {
                        cellClasses =
                          "border-border/70 bg-surface-muted/60 text-text-secondary hover:border-border";
                        titleClasses = "text-text-secondary";
                        statusTag = "Concluída";
                      }

                      return (
                        <td key={d.dateIso} className="align-top">
                          <button
                            type="button"
                            onClick={openBlockModal}
                            className={`flex min-h-[58px] w-full flex-col items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-center transition cursor-pointer hover:shadow-sm ${cellClasses}`}
                          >
                            {sessionsInCell.length === 1 ? (
                              <>
                                <span className={`text-[10px] font-extrabold ${titleClasses}`}>
                                  {totalEnrolled}/{totalMax} inscr.
                                  {statusTag ? ` • ${statusTag}` : ""}
                                </span>
                                <p className="truncate text-[10px] leading-tight text-text-secondary w-full">
                                  {formatDynamicRoomLabel(
                                    sessionsInCell[0].location || sessionsInCell[0].local
                                  )}
                                </p>
                              </>
                            ) : (
                              <>
                                <span className={`text-[10px] font-extrabold ${titleClasses}`}>
                                  {sessionsInCell.length} salas • {totalEnrolled}/{totalMax} inscr.
                                </span>
                                <p className="truncate text-[10px] leading-tight text-text-secondary w-full">
                                  Clique p/ gerenciar
                                </p>
                              </>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Legenda limpa no rodapé */}
        {mode === "trainee" ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-3 text-[11px] text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-primary/60" aria-hidden="true" />
              <span>Vaga disponível</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
              <span>Seu horário confirmado</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
              <span>Remarcação / Falta</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-border" aria-hidden="true" />
              <span>Esgotado / Encerrada</span>
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-3 text-[11px] text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-primary/50 bg-background" aria-hidden="true" />
              <span>Agendada</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
              <span>Você na banca / Líder</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
              <span>Livre na sua PCH</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
              <span>Ao Vivo</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-border" aria-hidden="true" />
              <span>Concluída</span>
            </span>
          </div>
        )}
      </Card>

      {/* Modal de Ações / Detalhes do Bloco Selecionado */}
      <Modal
        open={Boolean(selectedBlockKey)}
        onClose={() => setSelectedBlockKey(null)}
        title={
          selectedBlockKey
            ? `${selectedBlockKey.shortLabel} • ${selectedBlockKey.hour}:00`
            : "Detalhes do Horário"
        }
      >
        <div className="flex flex-col gap-3">
          {selectedBlockSessions.length === 0 ? (
            <p className="text-sm text-text-secondary text-center py-4">
              Nenhuma sessão encontrada neste horário.
            </p>
          ) : mode === "trainee" ? (
            selectedBlockSessions.map((slot) => {
              const isCurrentConfirmed =
                confirmedSlotId === slot.id && bookingStatus === "confirmado";
              const isRequestedReschedule =
                pendingReschedule?.newSlot?.id === slot.id &&
                bookingStatus === "aguardando_gestor";
              const isConcluded =
                slot.status === "concluida" || slot.currentStep === "concluido";

              return (
                <div
                  key={slot.id}
                  className={`rounded-2xl border p-4 flex flex-col gap-3 ${
                    isCurrentConfirmed
                      ? hasMissedDynamic
                        ? "border-warning bg-warning-light/25"
                        : "border-success bg-success-light/20"
                      : isRequestedReschedule
                        ? "border-warning bg-warning-light/20"
                        : "border-border/70 bg-background/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold font-headline text-primary">
                      {formatTimeRange(slot)}
                    </span>
                    {isCurrentConfirmed ? (
                      <Badge variant={hasMissedDynamic ? "warning" : "success"}>
                        {hasMissedDynamic
                          ? "Falta Registrada"
                          : hasCompletedDynamic
                            ? "Concluída"
                            : "Seu Horário"}
                      </Badge>
                    ) : isRequestedReschedule ? (
                      <Badge variant="warning">Solicitado</Badge>
                    ) : isConcluded ? (
                      <Badge variant="secondary">Encerrada</Badge>
                    ) : slot.isEsgotado ? (
                      <Badge variant="danger">Esgotada</Badge>
                    ) : (
                      <Badge variant="info">Disponível</Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                    <span className="font-semibold text-text-primary">
                      {formatDynamicRoomLabel(slot.local)}
                    </span>
                    {slot.isEsgotado ? (
                      <span className="font-semibold text-danger">
                        Vagas esgotadas (0 de {slot.maxVagas} disponíveis)
                      </span>
                    ) : (
                      <span>
                        Restam{" "}
                        <strong className="text-primary font-bold">
                          {slot.vagasRestantes}
                        </strong>{" "}
                        de {slot.maxVagas} vagas
                      </span>
                    )}
                  </div>

                  <div>
                    {bookingStatus === "nao_agendado" &&
                      (isConcluded ? (
                        <Button fullWidth variant="ghost" disabled className="opacity-70">
                          Sessão Encerrada
                        </Button>
                      ) : slot.isEsgotado ? (
                        <Button fullWidth variant="ghost" disabled className="opacity-70">
                          Vagas Esgotadas
                        </Button>
                      ) : (
                        <Button
                          fullWidth
                          variant="primary"
                          onClick={() => {
                            setSelectedBlockKey(null);
                            onConfirmPresence?.(slot);
                          }}
                        >
                          Confirmar Presença
                        </Button>
                      ))}

                    {isCurrentConfirmed &&
                      (hasCompletedDynamic ? (
                        <Button
                          fullWidth
                          variant="ghost"
                          disabled
                          className="bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold opacity-100 cursor-not-allowed text-xs"
                        >
                          Dinâmica Realizada
                        </Button>
                      ) : (
                        <Button
                          fullWidth
                          variant="secondary"
                          onClick={() => {
                            setSelectedBlockKey(null);
                            onRequestReschedule?.();
                          }}
                        >
                          ✏️ Solicitar Remarcação
                        </Button>
                      ))}

                    {bookingStatus === "confirmado" && !isCurrentConfirmed &&
                      (hasMissedDynamic && !isConcluded ? (
                        <Button
                          fullWidth
                          variant="primary"
                          onClick={() => {
                            setSelectedBlockKey(null);
                            onRequestReschedule?.();
                          }}
                        >
                          Escolher Nova Data
                        </Button>
                      ) : (
                        <Button fullWidth variant="ghost" disabled className="opacity-50">
                          Indisponível
                        </Button>
                      ))}

                    {bookingStatus === "aguardando_gestor" && (
                      <Button fullWidth variant="ghost" disabled className="text-warning-dark font-semibold">
                        Aguardando Aprovação
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            selectedBlockSessions.map((session) => {
              const sessionSlots = getSessionPchSlotIds(session);
              const isMyPchMatch = sessionSlots.some((slot) => safeMyPchSlots.includes(slot));
              const isSessionLeader = Boolean(
                currentUserId && session.liderBancaId === currentUserId
              );
              const isVolunteerConfirmed = Boolean(
                session.myEvalAtt &&
                  (session.myEvalAtt.confirmadoPrevia === true ||
                    session.myEvalAtt.presente === true)
              );
              const isAlreadyPresent = session.myEvalAtt?.presente === true;
              const isConcluded = session.status === "concluida";

              const pchMatchedIds = new Set();
              const pchFreeEvaluators = eligibleEvaluators.filter((ev) => {
                const slots = pchByUserMap[ev.id] || [];
                const matched = sessionSlots.some((slot) => slots.includes(slot));
                if (matched) pchMatchedIds.add(ev.id);
                return matched;
              });
              const evalList = Array.isArray(session.evalAttList) ? session.evalAttList : [];
              const confirmedPchCount = evalList.filter((e) => pchMatchedIds.has(e.userId)).length;
              const confirmedExtraCount = evalList.filter((e) => !pchMatchedIds.has(e.userId)).length;

              const canToggleInterest = Boolean(
                currentUserId &&
                  currentUserRole !== ROLES.TRAINEE &&
                  !isConcluded &&
                  !isSessionLeader &&
                  !isAlreadyPresent
              );

              return (
                <div
                  key={session.id}
                  className="rounded-2xl border border-border/80 bg-background/50 p-4 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          session.status === "em_andamento"
                            ? "primary"
                            : session.status === "concluida"
                              ? "success"
                              : "secondary"
                        }
                      >
                        {session.status === "em_andamento"
                          ? "Ao Vivo"
                          : session.status === "concluida"
                            ? "Concluída"
                            : "Agendada"}
                      </Badge>
                      {isSessionLeader && <Badge variant="primary">Líder da Sessão</Badge>}
                      {!isSessionLeader && isMyPchMatch && (
                        <Badge variant="info">Seu horário na PCH</Badge>
                      )}
                      {!isSessionLeader && isAlreadyPresent && (
                        <Badge variant="success">Presença confirmada</Badge>
                      )}
                      {!isSessionLeader && !isAlreadyPresent && isVolunteerConfirmed && (
                        <Badge variant="success">Pré-confirmado</Badge>
                      )}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-text-primary text-sm">{session.title}</h4>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {session.date} • {formatTimeRange(session)} •{" "}
                      {formatDynamicRoomLabel(session.location || session.local)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white p-3 border border-border/60 text-xs space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-text-secondary">Candidatos inscritos:</span>
                      <span className="font-bold text-text-primary">
                        {session.totalCandidates ?? 0}/
                        {session.maxLimit ?? session.maxVagas ?? session.availableSeats ?? 10}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-text-secondary">Líder da Banca:</span>
                      <span className="font-bold text-text-primary truncate">
                        {session.liderBancaName ||
                          (session.evaluators ? session.evaluators.join(", ") : null) ||
                          session.instructor ||
                          "A definir na sala"}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-text-secondary">Banca livre na PCH:</span>
                      <span className="font-bold text-text-primary">
                        {pchFreeEvaluators.length} avaliador(es)
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-text-secondary">Avaliadores pré-confirmados:</span>
                      <span className="font-bold text-text-primary">
                        {evalList.length > 0 && confirmedExtraCount > 0
                          ? `${evalList.length} (${confirmedPchCount} PCH • ${confirmedExtraCount} fora)`
                          : evalList.length}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {canToggleInterest && !isVolunteerConfirmed && (
                      <Button
                        variant="secondary"
                        className="w-full text-xs !min-h-[38px] !py-2 !px-3"
                        disabled={evaluatorActionLoadingId === session.id}
                        onClick={() => onJoinAsEvaluator?.(session.id)}
                      >
                        {evaluatorActionLoadingId === session.id
                          ? "Salvando..."
                          : "Confirmar participação"}
                      </Button>
                    )}

                    {canToggleInterest && isVolunteerConfirmed && !isAlreadyPresent && (
                      <Button
                        variant="ghost"
                        className="w-full text-xs !min-h-[38px] !py-2 !px-3 border border-border/80"
                        disabled={evaluatorActionLoadingId === session.id}
                        onClick={() => onLeaveAsEvaluator?.(session.id)}
                      >
                        {evaluatorActionLoadingId === session.id
                          ? "Removendo..."
                          : "Cancelar confirmação"}
                      </Button>
                    )}

                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        className="flex-1 text-xs !min-h-[38px] !py-2 !px-3"
                        onClick={() => {
                          setSelectedBlockKey(null);
                          onOpenSessionDetails?.(session);
                        }}
                      >
                        Detalhes
                      </Button>
                      {canManage && (
                        <Button
                          variant="secondary"
                          disabled={isConcluded}
                          className="flex-1 text-xs !min-h-[38px] !py-2 !px-3"
                          onClick={() => {
                            setSelectedBlockKey(null);
                            onEditSession?.(session);
                          }}
                        >
                          Editar
                        </Button>
                      )}
                    </div>

                    <Button
                      variant="primary"
                      className="w-full text-xs !min-h-[40px] !py-2 !px-4"
                      onClick={() => {
                        setSelectedBlockKey(null);
                        onEnterSession?.(session.id);
                      }}
                    >
                      {session.status === "em_andamento"
                        ? "Acessar Sessão Ao Vivo ➔"
                        : "Iniciar / Ver Sessão ➔"}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Modal>
    </>
  );
}
