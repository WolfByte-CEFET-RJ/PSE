import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../../../app/services/firebase';
import { useAuth } from '../../../../app/auth/AuthContext';
import { ROLES } from '../../../../app/auth/roles';
import { fazerLogout } from '../../../../app/services/authService';
import { buildEditionFilters, formatPseEdition } from '../../../../app/services/pseService';
import { getPreviousSemesterString } from '../../../../app/services/systemService';
import {
  PCH_MIN_WEEKDAY_HOURS,
  countWeekdayHours,
  getPreviousSemesterPch,
  getUserPch,
  sanitizeSlotModes,
  saveUserPch,
} from '../../../../app/services/pchService';
import logo from '../../../../assets/logo.svg';
import { PchScheduleGrid } from '../../../../components/composed/PchScheduleGrid/PchScheduleGrid';
import { Card } from '../../../../components/ui/Card/Card';
import { Badge } from '../../../../components/ui/Badge/Badge';
import { Button } from '../../../../components/ui/Button/Button';

export function PchOnboardingPage() {
  const navigate = useNavigate();
  const { user, setUser, currentRole, activePse, activeSemester, needsPchOnboarding } = useAuth();

  const isMember = currentRole !== ROLES.TRAINEE;
  const rawTargetSemester = isMember
    ? activeSemester
    : activePse?.edition || activeSemester;
  const formattedTarget = formatPseEdition(rawTargetSemester);
  const targetSemester = formattedTarget !== '---' ? formattedTarget : String(rawTargetSemester || '');
  const prevSemesterLabel = getPreviousSemesterString(targetSemester);

  const [slots, setSlots] = useState([]);
  const [slotModes, setSlotModes] = useState({});
  const [applicationId, setApplicationId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copyingPrev, setCopyingPrev] = useState(false);
  const [saving, setSaving] = useState(false);
  const [infoMessage, setInfoMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Se o usuário já está em dia (ex: abriu /pch manualmente depois de salvar), permite ir para /home
  useEffect(() => {
    if (!loading && !needsPchOnboarding && user && !saving) {
      navigate('/home', { replace: true });
    }
  }, [loading, needsPchOnboarding, user, saving, navigate]);

  // Carrega PCH existente e (para trainees) o ID da inscrição ativa
  useEffect(() => {
    let active = true;
    if (!user?.id || !targetSemester) {
      setLoading(false);
      return;
    }

    const loadInitial = async () => {
      setLoading(true);
      try {
        const pchDoc = await getUserPch(user.id, targetSemester).catch(() => null);
        if (!active) return;

        if (pchDoc && Array.isArray(pchDoc.slots)) {
          setSlots(pchDoc.slots);
          setSlotModes(sanitizeSlotModes(pchDoc.slots, pchDoc.slotModes));
        }

        if (!isMember) {
          const editionFilters = activePse?.edition ? buildEditionFilters(activePse.edition) : [];
          let snap = null;
          if (editionFilters.length > 0) {
            snap = await getDocs(
              query(
                collection(db, 'applications'),
                where('userId', '==', user.id),
                where('edition', 'in', editionFilters),
                limit(1)
              )
            );
          }
          if (!snap || snap.empty) {
            snap = await getDocs(
              query(collection(db, 'applications'), where('userId', '==', user.id), limit(1))
            );
          }
          if (active && snap && !snap.empty) {
            const appDoc = snap.docs[0];
            const appData = appDoc.data();
            setApplicationId(appDoc.id);
            if ((!pchDoc || !pchDoc.slots?.length) && Array.isArray(appData.pchSlots) && appData.pchSlots.length > 0) {
              setSlots(appData.pchSlots);
              setSlotModes(sanitizeSlotModes(appData.pchSlots, appData.pchSlotModes));
            }
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadInitial();
    return () => {
      active = false;
    };
  }, [user?.id, targetSemester, isMember, activePse?.edition]);

  const handleCopyFromPrevious = async () => {
    if (!user?.id || copyingPrev) return;
    setCopyingPrev(true);
    setErrorMessage('');
    setInfoMessage('');
    try {
      const { prevSemester, data } = await getPreviousSemesterPch(user.id, targetSemester);
      if (data && Array.isArray(data.slots) && data.slots.length > 0) {
        setSlots(data.slots);
        setSlotModes(sanitizeSlotModes(data.slots, data.slotModes));
        setInfoMessage(
          `📋 ${data.slots.length} horários livres copiados de ${prevSemester}! Revise os modos Presencial/Online e salve.`
        );
      } else {
        setErrorMessage(`ℹ️ Nenhuma grade salva encontrada no semestre anterior (${prevSemester}).`);
      }
    } catch (_err) {
      setErrorMessage('❌ Não foi possível buscar a grade do semestre anterior.');
    } finally {
      setCopyingPrev(false);
    }
  };

  const weekdayHours = countWeekdayHours(slots);
  const meetsMinimum = weekdayHours >= PCH_MIN_WEEKDAY_HOURS;

  const handleSaveAndContinue = async () => {
    if (!user?.id || saving) return;
    setErrorMessage('');
    setInfoMessage('');

    if (!meetsMinimum) {
      setErrorMessage(
        `⚠️ Marque pelo menos ${PCH_MIN_WEEKDAY_HOURS} horas livres entre Segunda e Sexta para continuar (atual: ${weekdayHours}h).`
      );
      return;
    }

    setSaving(true);
    try {
      const result = await saveUserPch({
        userId: user.id,
        semestre: targetSemester,
        tipoUsuario: isMember ? 'membro' : 'trainee',
        equipes: user?.teams ?? [],
        slots,
        slotModes,
        applicationId: isMember ? null : applicationId,
      });

      setSlots(result.slots);
      setSlotModes(result.slotModes);
      setUser((prev) =>
        prev
          ? {
              ...prev,
              ultimoPchSemestre: targetSemester,
              pchTotalHoras: result.totalHorasLivres,
            }
          : prev
      );
      navigate('/home', { replace: true });
    } catch (err) {
      if (err?.code === 'pch/min-weekday-hours') {
        setErrorMessage(`⚠️ ${err.message}`);
      } else if (err?.code === 'permission-denied') {
        setErrorMessage(
          `❌ Sem permissão para salvar sua disponibilidade (${err.code}${err?.failedStep ? ` em ${err.failedStep}` : ''}).`
        );
      } else {
        setErrorMessage('❌ Erro ao salvar sua disponibilidade. Tente novamente.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await fazerLogout();
    navigate('/login', { replace: true });
  };

  return (
    <main className="min-h-screen bg-background py-6 px-4 md:px-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        {/* Cabeçalho enxuto (sem BottomNavigation — bloqueia acesso ao resto do app até salvar) */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-white px-5 py-4 shadow-xs">
          <div className="flex items-center gap-3">
            <img
              src={logo}
              alt="IEEE CEFET/RJ"
              className="h-9 w-auto object-contain"
            />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Passo obrigatório • {targetSemester}
              </p>
              <h1 className="text-lg font-extrabold text-text-primary leading-tight">
                Preencha sua Disponibilidade Semanal (PCH)
              </h1>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            onClick={handleLogout}
            className="text-xs font-bold text-text-secondary hover:text-error"
          >
            Sair da conta
          </Button>
        </header>

        <Card className="flex flex-col gap-5 p-5 md:p-6">
          <div className="flex flex-col gap-2 border-b border-border/60 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="warning">Obrigatório para acessar o app</Badge>
              <Badge variant={meetsMinimum ? 'success' : 'warning'}>
                Mínimo Seg–Sex: {weekdayHours}/{PCH_MIN_WEEKDAY_HOURS}h
              </Badge>
            </div>
            <p className="text-sm text-text-secondary leading-relaxed">
              Olá, <strong className="text-text-primary">{user?.name ?? 'usuário'}</strong>! Antes de entrar na plataforma, marque pelo menos{' '}
              <strong className="text-text-primary">{PCH_MIN_WEEKDAY_HOURS} horas livres em dias úteis (Segunda a Sexta)</strong>.{' '}
              Você pode definir cada bloco como <strong className="text-emerald-700">Presencial</strong> ou{' '}
              <strong className="text-sky-700">Online</strong> — e poderá editar sua grade depois no seu perfil sempre que precisar.
            </p>
            <p className="text-[11px] text-text-secondary">
              ℹ️ A <strong>Dinâmica em Grupo</strong> permanece sempre presencial; a opção <strong>Online</strong> é considerada apenas para entrevistas e reuniões.
            </p>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-text-secondary animate-pulse">
              Carregando sua grade horária...
            </p>
          ) : (
            <PchScheduleGrid
              value={slots}
              onChange={setSlots}
              slotModes={slotModes}
              onSlotModesChange={setSlotModes}
              minWeekdayHours={PCH_MIN_WEEKDAY_HOURS}
              onCopyPrevious={isMember ? handleCopyFromPrevious : null}
              previousSemesterLabel={prevSemesterLabel}
              copyLoading={copyingPrev}
            />
          )}

          {infoMessage && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-success bg-success-light p-3 text-xs font-bold text-success"
            >
              {infoMessage}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-error/40 bg-error-light/30 p-3 text-xs font-bold text-error"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border/60 pt-4">
            <span className="text-xs text-text-secondary">
              {meetsMinimum
                ? `✅ Mínimo atingido (${weekdayHours}h em dias úteis). Pronto para salvar!`
                : `Faltam ${PCH_MIN_WEEKDAY_HOURS - weekdayHours}h livres entre Segunda e Sexta.`}
            </span>
            <Button
              type="button"
              variant="primary"
              disabled={saving || loading || !meetsMinimum}
              onClick={handleSaveAndContinue}
              className="sm:min-w-[240px]"
            >
              {saving ? 'Salvando PCH...' : '💾 Salvar PCH e Entrar no Sistema'}
            </Button>
          </div>
        </Card>
      </div>
    </main>
  );
}
