// ============================================================================
// PchHeatmapPanel.jsx — ETAPA 06 (Sub-Fase 6A, reutilizável na 6B)
// Painel visual do "Mapa de Calor" de horários (de 1 em 1 hora).
//
// O que ele faz:
//   1. Carrega a PCH dos avaliadores aptos (+ fallback dos candidatos);
//   2. Roda o motor calculateScheduleHeatmap() em memória;
//   3. Mostra Top 5 + grade 6x14 colorida;
//   4. Ao clicar num bloco, mostra quem está livre e o botão
//      "Usar este horário no formulário", que devolve a sugestão ao modal pai.
//   Ele NÃO cria sessões nem agenda candidatos!
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
import { Badge } from '../../../components/ui/Badge/Badge';
import { Button } from '../../../components/ui/Button/Button';
import { useAuth } from '../../../app/auth/AuthContext';
import { listAllUsers } from '../../../app/services/userService';
import {
  listPchWithModesBySemester,
  PCH_DAYS,
  PCH_HOURS,
  PCH_MODES,
  buildSlotId,
} from '../../../app/services/pchService';
import { isEligibleForEvaluator } from '../../../app/services/systemService';
import { formatEquipeDisplayName, normalizeTeamRoot } from '../../../app/services/cargosService';
import { ROLES } from '../../../app/auth/roles';
import {
  calculateScheduleHeatmap,
  calculateEvaluatorHeatmap,
  getNextDateForWeekday,
  DEFAULT_CANDIDATES_PER_EVALUATOR,
} from '../../../app/services/smartMatchingEngine';

export function PchHeatmapPanel({
  candidates = [], // [{ userId, name, team, pchSlots, pchSlotModes, sessionInfo, slotInfo }]
  pseEdition = '',
  ratio = DEFAULT_CANDIDATES_PER_EVALUATOR,
  unscheduledLabel = 'Só quem ainda não se inscreveu',
  showTeams = false,
  showModes = false, // true apenas na Entrevista (Dinâmica permanece presencial)
  teamFilter = null, // 'CS' | 'RAS' — quando informado, filtra apenas avaliadores e candidatos dessa equipe
  excludeDays = [], // ex: ['sab'] em Dinâmica e Entrevista
  evaluatorOnly = false, // true na Entrevista: recomenda apenas com base na PCH dos avaliadores
  onUseSlot, // (sugestão) => void
}) {
  const { activeSemester } = useAuth();
  const normalizedTeamFilter = teamFilter ? normalizeTeamRoot(teamFilter) : null;
  const activeDays = useMemo(
    () => PCH_DAYS.filter((d) => !excludeDays.includes(d.id)),
    [excludeDays]
  );

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [evaluators, setEvaluators] = useState([]);
  const [candidatePchMap, setCandidatePchMap] = useState({});
  const [candidateModeMap, setCandidateModeMap] = useState({});
  const [evaluatorModeMap, setEvaluatorModeMap] = useState({});
  const [onlyUnscheduled, setOnlyUnscheduled] = useState(true);
  const [selectedSlotId, setSelectedSlotId] = useState(null);

  // Carrega 1x: usuários (para saber quem é banca apta) + PCH do semestre e da edição do PSE
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const [users, memberPchData, editionPchData] = await Promise.all([
          listAllUsers(),
          listPchWithModesBySemester(activeSemester),
          pseEdition && pseEdition !== activeSemester
            ? listPchWithModesBySemester(pseEdition)
            : Promise.resolve({ slotsByUser: {}, modesByUser: {} }),
        ]);
        if (!active) return;

        // Banca apta: ativo, não-trainee e que passe na regra oficial de carência (+6m ou isento)
        // Quando teamFilter é informado (Entrevista), mantém apenas membros da mesma equipe (CS/WolfByte ou RAS/WolfBotz)
        const userBelongsToTeam = (u, targetRoot) => {
          if (!targetRoot) return true;
          const roots = new Set([
            ...(Array.isArray(u.teams) ? u.teams.map((t) => normalizeTeamRoot(t)) : []),
            ...(Array.isArray(u.cargosAtivos) ? u.cargosAtivos.map((c) => normalizeTeamRoot(c?.equipe)) : []),
          ].filter(Boolean));
          return roots.has(targetRoot);
        };

        const banca = users
          .filter(
            (u) =>
              u.status === 'ativo' &&
              u.cargo !== ROLES.TRAINEE &&
              isEligibleForEvaluator(u.semestreIngresso, activeSemester, u.cargo) &&
              userBelongsToTeam(u, normalizedTeamFilter)
          )
          .map((u) => ({
            id: u.id,
            name: u.name,
            cargo: u.cargo,
            teams: Array.isArray(u.teams) ? u.teams : [],
            slots: memberPchData.slotsByUser[u.id] ?? [],
            slotModes: memberPchData.modesByUser[u.id] ?? {},
          }));

        setEvaluators(banca);
        setEvaluatorModeMap(memberPchData.modesByUser);
        setCandidatePchMap({ ...memberPchData.slotsByUser, ...editionPchData.slotsByUser });
        setCandidateModeMap({ ...memberPchData.modesByUser, ...editionPchData.modesByUser });
      } catch (_err) {
        if (active) setLoadError('Não foi possível carregar a PCH (verifique se você faz parte da Banca).');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [activeSemester, pseEdition, normalizedTeamFilter]);

  // Monta a lista final de candidatos com seus horários (inscrição -> fallback na coleção PCH)
  const preparedCandidates = useMemo(
    () =>
      candidates
        .filter((c) => !onlyUnscheduled || !(c.sessionInfo || c.slotInfo))
        .filter((c) => !normalizedTeamFilter || normalizeTeamRoot(c.team) === normalizedTeamFilter)
        .map((c) => ({
          id: c.userId,
          name: c.name,
          team: c.team,
          slots: c.pchSlots?.length ? c.pchSlots : candidatePchMap[c.userId] ?? [],
          slotModes: c.pchSlotModes ?? candidateModeMap[c.userId] ?? {},
        })),
    [candidates, onlyUnscheduled, candidatePchMap, candidateModeMap, normalizedTeamFilter]
  );

  const candidatesWithoutPch = preparedCandidates.filter((c) => c.slots.length === 0).length;
  const evaluatorsWithoutPch = evaluators.filter((e) => e.slots.length === 0).length;

  // Roda o motor (em memória) sempre que filtros/dados mudarem
  const heatmap = useMemo(
    () =>
      evaluatorOnly
        ? calculateEvaluatorHeatmap({
            evaluators,
            evaluatorModesById: evaluatorModeMap,
            excludeDays,
          })
        : calculateScheduleHeatmap({
            candidates: preparedCandidates,
            evaluators,
            ratio,
            candidateModesById: candidateModeMap,
            evaluatorModesById: evaluatorModeMap,
            allowOnline: showModes,
            excludeDays,
          }),
    [evaluatorOnly, preparedCandidates, evaluators, ratio, candidateModeMap, evaluatorModeMap, showModes, excludeDays]
  );

  const selectedCell = selectedSlotId ? heatmap.cells[selectedSlotId] : null;

  // Cor da célula de acordo com status e intensidade
  const getCellClass = (cell) => {
    if (cell.status === 'vazio') return 'bg-surface-muted/50 text-text-secondary/50';
    if (cell.status === 'sem_banca') return 'bg-error-light/40 text-error';
    const ratio = heatmap.maxAttendable ? cell.attendable / heatmap.maxAttendable : 0;
    if (cell.status === 'parcial') return 'bg-warning-light/60 text-text-primary';
    if (ratio >= 0.75) return 'bg-emerald-600 text-white';
    if (ratio >= 0.4) return 'bg-emerald-400 text-white';
    return 'bg-emerald-100 text-emerald-900';
  };

  const handleUseSlot = (cell) => {
    if (!onUseSlot || !cell) return;
    const nextHour = String(Number(cell.hour) + 1).padStart(2, '0');
    onUseSlot({
      date: getNextDateForWeekday(cell.dayId),
      horaInicio: `${cell.hour}:00`,
      horaFim: `${nextHour}:00`,
      suggestedSeats: Math.max(1, cell.candidates.length),
      suggestedMode: showModes ? cell.suggestedMode || 'Presencial' : 'Presencial',
    });
  };

  if (loading) {
    return (
      <p className="py-8 text-center text-xs text-text-secondary animate-pulse">
        Cruzando a PCH dos candidatos e da banca...
      </p>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-error/40 bg-error-light/30 p-3 text-xs font-bold text-error">
        {loadError}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 select-none">
      {/* Resumo + filtro */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-surface-muted/40 p-2.5">
        <div className="flex flex-wrap gap-1.5">
          {!evaluatorOnly && (
            <Badge variant="info">👤 {preparedCandidates.length} candidatos</Badge>
          )}
          <Badge variant="primary">
            🏛️ {evaluators.length} avaliadores aptos{normalizedTeamFilter ? ` (${formatEquipeDisplayName(normalizedTeamFilter)})` : ''}
          </Badge>
        </div>
        {!evaluatorOnly && (
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={onlyUnscheduled}
              onChange={(e) => {
                setOnlyUnscheduled(e.target.checked);
                setSelectedSlotId(null);
              }}
              className="h-3.5 w-3.5"
            />
            {unscheduledLabel}
          </label>
        )}
      </div>

      {((!evaluatorOnly && candidatesWithoutPch > 0) || evaluatorsWithoutPch > 0) && (
        <p className="rounded-lg bg-warning-light/40 px-2.5 py-1.5 text-[11px] text-text-primary">
          {evaluatorOnly
            ? `⚠️ ${evaluatorsWithoutPch} avaliador(es) ainda não preencheram a PCH (não aparecem no mapa).`
            : `⚠️ ${candidatesWithoutPch} candidato(s) e ${evaluatorsWithoutPch} avaliador(es) ainda não preencheram a PCH (não aparecem no mapa).`}
        </p>
      )}

      {excludeDays.includes('sab') && (
        <p className="text-[11px] text-text-secondary">
          ℹ️ Sábados não são exibidos pois dinâmicas e entrevistas ocorrem apenas de segunda a sexta.
        </p>
      )}

      {/* Top 5 */}
      {heatmap.top.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-text-secondary">
            🏆 Top 5 melhores horários
          </span>
          <div className="flex flex-wrap gap-1.5">
            {heatmap.top.map((cell, idx) => (
              <button
                key={cell.slotId}
                type="button"
                onClick={() => setSelectedSlotId(cell.slotId)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  selectedSlotId === cell.slotId
                    ? 'border-primary bg-primary-light text-primary'
                    : 'border-border bg-white text-text-primary hover:border-primary/40'
                }`}
              >
                {idx + 1}º {cell.dayLabel} {cell.hour}h ·{' '}
                {evaluatorOnly
                  ? `${cell.evaluators.length}🏛️ (${cell.modeStats?.evalPresencial ?? 0} pres. / ${cell.modeStats?.evalOnline ?? 0} onl.)`
                  : `${cell.candidates.length}👤 ${cell.evaluators.length}🏛️`}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="rounded-lg bg-surface-muted/60 px-2.5 py-2 text-[11px] text-text-secondary">
          {evaluatorOnly
            ? 'Nenhum avaliador com PCH disponível de segunda a sexta. Use o modo '
            : 'Nenhum horário com candidatos e banca em comum. Use o modo '}
          <strong>✏️ Preencher Manualmente</strong>.
        </p>
      )}

      {/* Grade */}
      <div className="max-h-72 overflow-auto rounded-xl border border-border/80">
        <table className="w-full min-w-[420px] border-collapse text-center text-[10px]">
          <thead className="sticky top-0 bg-surface-muted">
            <tr>
              <th className="px-1 py-1.5 text-text-secondary">Hora</th>
              {activeDays.map((d) => (
                <th key={d.id} className="px-1 py-1.5 font-extrabold text-primary">
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PCH_HOURS.map((hour) => (
              <tr key={hour}>
                <td className="px-1 py-0.5 font-bold text-text-secondary">{hour}h</td>
                {activeDays.map((d) => {
                  const cell = heatmap.cells[buildSlotId(d.id, hour)];
                  const isSelected = selectedSlotId === cell.slotId;
                  return (
                    <td key={cell.slotId} className="p-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedSlotId(cell.slotId)}
                        title={
                          evaluatorOnly
                            ? `${d.label} ${hour}:00 — ${cell.evaluators.length} avaliadores livres`
                            : `${d.label} ${hour}:00 — ${cell.candidates.length} candidatos, ${cell.evaluators.length} avaliadores`
                        }
                        className={`h-6 w-full rounded-md font-bold transition cursor-pointer ${getCellClass(cell)} ${
                          isSelected ? 'ring-2 ring-primary ring-offset-1' : ''
                        }`}
                      >
                        {evaluatorOnly
                          ? cell.evaluators.length > 0
                            ? `${cell.evaluators.length}🏛️`
                            : ''
                          : cell.candidates.length > 0
                            ? `${cell.candidates.length}·${cell.evaluators.length}`
                            : ''}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[10px] text-text-secondary">
        {evaluatorOnly ? (
          <>
            Legenda: <strong>Y🏛️</strong> = avaliadores livres da equipe. 🟢 2+ avaliadores (ideal) · 🟡 1 avaliador.
            O mapa apenas sugere os melhores horários — ninguém é vinculado automaticamente.
          </>
        ) : (
          <>
            Legenda: <strong>X·Y</strong> = candidatos·avaliadores livres. 🟢 ideal · 🟡 falta banca (1 avaliador p/{' '}
            {ratio}) · 🔴 sem banca. O mapa apenas sugere os melhores dias/horários — ninguém é vinculado automaticamente.
          </>
        )}
      </p>

      {/* Detalhes do bloco selecionado */}
      {selectedCell && (
        <div className="flex flex-col gap-2 rounded-xl border border-primary/30 bg-primary-light/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-text-primary">
              {selectedCell.dayLabel} • {selectedCell.hour}:00 –{' '}
              {String(Number(selectedCell.hour) + 1).padStart(2, '0')}:00
            </span>
            {showModes && selectedCell.suggestedMode && (
              <Badge variant={selectedCell.suggestedMode === 'Online (Remoto)' ? 'info' : 'success'}>
                {selectedCell.suggestedMode === 'Online (Remoto)'
                  ? '💻 Sugestão: Online'
                  : '🏢 Sugestão: Presencial'}
              </Badge>
            )}
          </div>
          <div className={`grid gap-2 ${evaluatorOnly ? '' : 'sm:grid-cols-2'} text-[11px]`}>
            {!evaluatorOnly && (
              <div>
                <p className="font-bold text-text-secondary">👤 Candidatos livres ({selectedCell.candidates.length})</p>
                <p className="text-text-primary">
                  {selectedCell.candidates
                    .map((c) => {
                      const modeTag = showModes
                        ? c.mode === PCH_MODES.AMBOS
                          ? ' 🏢💻'
                          : c.mode === PCH_MODES.ONLINE
                            ? ' 💻'
                            : ' 🏢'
                        : '';
                      const base = showTeams && c.team && c.team !== '---' ? `${c.name} (${c.team})` : c.name;
                      return `${base}${modeTag}`;
                    })
                    .join(', ') || '—'}
                </p>
              </div>
            )}
            <div>
              <p className="font-bold text-text-secondary">🏛️ Banca livre ({selectedCell.evaluators.length})</p>
              <p className="text-text-primary">
                {selectedCell.evaluators
                  .map((e) => {
                    const teamsLabel = e.teams?.map(formatEquipeDisplayName).join('/');
                    const modeTag = showModes
                      ? e.mode === PCH_MODES.AMBOS
                        ? ' 🏢💻'
                        : e.mode === PCH_MODES.ONLINE
                          ? ' 💻'
                          : ' 🏢'
                      : '';
                    const base = showTeams && teamsLabel ? `${e.name} (${teamsLabel})` : e.name;
                    return `${base}${modeTag}`;
                  })
                  .join(', ') || '—'}
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              className="min-h-0 px-3 py-1.5 text-xs"
              onClick={() => handleUseSlot(selectedCell)}
            >
              ✅ Usar este horário no formulário ➔
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
