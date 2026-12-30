import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { doc, updateDoc, getDocs, query, collection, where, limit } from "firebase/firestore";
import { verifyBeforeUpdateEmail } from "firebase/auth";
import { auth, db } from "../../../app/services/firebase";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { PchScheduleGrid } from "../../../components/composed/PchScheduleGrid/PchScheduleGrid";
import { navigationItems } from "../../../app/config/navigation";
import { getPseTeamOptionLabel } from "../../../app/config/pseTeams";
import {
  PCH_MIN_WEEKDAY_HOURS,
  getUserPch,
  sanitizeSlotModes,
  saveUserPch,
} from "../../../app/services/pchService";
import { buildEditionFilters, formatPseEdition } from "../../../app/services/pseService";
import { useAuth } from "../../../app/auth/AuthContext";

const applicationSchema = z.object({
  name: z.string().min(1, 'O nome é obrigatório.').min(3, 'O nome deve ter ao menos 3 caracteres.'),
  email: z
    .string()
    .min(1, 'O e-mail é obrigatório.')
    .regex(
      /^[a-zA-Z]+(\.[a-zA-Z]+)+(\.\d+)?@aluno\.cefet-rj\.br$/,
      'Use seu e-mail institucional (ex: nome.sobrenome@aluno.cefet-rj.br).'
    ),
  matricula: z.string().optional(),
  team: z.string().optional(),
  phone: z
    .string()
    .min(1, 'O telefone é obrigatório.')
    .regex(
      /^\(\d{2}\) \d{4,5}-\d{4}$/,
      'Formato inválido. Use (XX) XXXXX-XXXX.'
    ),
});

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

export function ApplicationSummaryPage() {
  const navigate = useNavigate();
  const { user, setUser, activePse, activeSemester } = useAuth();

  const [isEditing, setIsEditing] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [appId, setAppId] = useState(null);
  const [appEdition, setAppEdition] = useState(null);
  const [applicationDate, setApplicationDate] = useState(null);

  // Estados da Grade Semanal do Candidato (PCH — Etapa 05)
  const [pchSlots, setPchSlots] = useState([]);
  const [pchSlotModes, setPchSlotModes] = useState({});
  const [savingPch, setSavingPch] = useState(false);
  const [pchToast, setPchToast] = useState('');
  const [pchError, setPchError] = useState('');

  // Puxa dados reais do usuário logado; template só se o campo não existir
  const [savedData, setSavedData] = useState({
    name: user?.nome || user?.name || "",
    email: user?.email || "",
    matricula: user?.matricula || "",
    team: "", // Virá da coleção applications
    phone: user?.telefone || "",
  });

  // Formata a data de inscrição no formato compacto DD/MM (ex: "28/12")
  const dataInscricao = (() => {
    const dataRef = applicationDate || user?.criadoEm;
    if (!dataRef) return '--/--';
    let parsedDate = null;
    if (typeof dataRef === 'string') {
      parsedDate = new Date(dataRef);
    } else if (typeof dataRef?.toDate === 'function') {
      parsedDate = dataRef.toDate();
    } else if (typeof dataRef?.seconds === 'number') {
      parsedDate = new Date(dataRef.seconds * 1000);
    } else if (dataRef instanceof Date) {
      parsedDate = dataRef;
    }
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) return '--/--';
    const day = String(parsedDate.getDate()).padStart(2, '0');
    const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}`;
  })();

  // Máscara de telefone: formata automaticamente enquanto digita
  function formatarTelefone(valor) {
    const digitos = valor.replace(/\D/g, '').slice(0, 11);
    if (digitos.length === 0) return '';
    if (digitos.length <= 2) return `(${digitos}`;
    if (digitos.length <= 7) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  }

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(applicationSchema),
    defaultValues: savedData,
    mode: 'onChange',
  });

  // Busca a inscrição na coleção applications (priorizando a edição ativa) + grade semanal (PCH)
  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    const fetchApp = async () => {
      try {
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

        if (!active) return;

        if (!snap.empty) {
          const appDoc = snap.docs[0];
          const appData = appDoc.data();
          const rawEdition = appData.edition || activePse?.edition || activeSemester;
          const editionStr = formatPseEdition(rawEdition) !== '---'
            ? formatPseEdition(rawEdition)
            : String(rawEdition);

          setAppId(appDoc.id);
          setAppEdition(editionStr);

          if (appData.inscritoEm) {
            setApplicationDate(appData.inscritoEm);
          }

          if (Array.isArray(appData.pchSlots) && appData.pchSlots.length > 0) {
            setPchSlots(appData.pchSlots);
            setPchSlotModes(sanitizeSlotModes(appData.pchSlots, appData.pchSlotModes));
          } else {
            try {
              const pchDoc = await getUserPch(user.id, editionStr);
              if (active && pchDoc && Array.isArray(pchDoc.slots)) {
                setPchSlots(pchDoc.slots);
                setPchSlotModes(sanitizeSlotModes(pchDoc.slots, pchDoc.slotModes));
              }
            } catch (pchErr) {
              console.warn('[ApplicationSummary] Erro ao carregar PCH:', pchErr);
            }
          }

          setSavedData((prev) => {
            const newSavedData = {
              ...prev,
              name: user?.nome || user?.name || prev.name,
              email: user?.email || prev.email,
              matricula: user?.matricula || prev.matricula,
              phone: user?.telefone || prev.phone,
              team: appData.equipeDesejada || "",
            };
            reset(newSavedData);
            return newSavedData;
          });
        } else {
          // Sem documento em applications: ainda carrega o PCH salvo diretamente pelo semestre ativo
          const fallbackEdition = formatPseEdition(activePse?.edition || activeSemester);
          const editionStr = fallbackEdition !== '---'
            ? fallbackEdition
            : String(activePse?.edition || activeSemester || '');
          if (editionStr) {
            setAppEdition(editionStr);
            const pchDoc = await getUserPch(user.id, editionStr).catch(() => null);
            if (active && pchDoc && Array.isArray(pchDoc.slots)) {
              setPchSlots(pchDoc.slots);
              setPchSlotModes(sanitizeSlotModes(pchDoc.slots, pchDoc.slotModes));
            }
          }
        }
      } catch (err) {
        console.error('[ApplicationSummary] Erro ao buscar inscrição:', err);
      }
    };

    fetchApp();
    return () => {
      active = false;
    };
  }, [user?.id, activePse?.edition, activeSemester]);

  // Salva a grade semanal (PCH) do Trainee no Firestore
  const handleSaveTraineePch = async () => {
    if (!user?.id || savingPch) return;
    setSavingPch(true);
    setPchError('');
    setPchToast('');

    const rawSemestre = appEdition || activePse?.edition || activeSemester;
    const formattedSemestre = formatPseEdition(rawSemestre);
    const targetSemestre = formattedSemestre !== '---' ? formattedSemestre : String(rawSemestre || '');

    try {
      const result = await saveUserPch({
        userId: user.id,
        semestre: targetSemestre,
        tipoUsuario: 'trainee',
        equipes: user?.teams ?? [],
        slots: pchSlots,
        slotModes: pchSlotModes,
        applicationId: appId,
      });

      setPchSlots(result.slots);
      setPchSlotModes(result.slotModes);
      setUser((prev) =>
        prev
          ? {
              ...prev,
              ultimoPchSemestre: targetSemestre,
              pchTotalHoras: result.totalHorasLivres,
            }
          : prev
      );
      setPchToast(`✅ Disponibilidade semanal salva com sucesso (${result.totalHorasLivres}h livres)!`);
      setTimeout(() => setPchToast(''), 5000);
    } catch (err) {
      if (err?.code === 'pch/min-weekday-hours') {
        setPchError(`⚠️ ${err.message}`);
        return;
      }
      console.error('[ApplicationSummary] Erro ao salvar PCH:', err, {
        failedStep: err?.failedStep,
        userId: user.id,
        role: user?.role,
        targetSemestre,
        appId,
        slotsCount: pchSlots.length,
      });
      const stepLabel = err?.failedStep ? ` em ${err.failedStep}` : '';
      const detail = err?.code ? ` (${err.code}${stepLabel})` : stepLabel;
      setPchError(
        err?.code === 'permission-denied'
          ? `❌ Sem permissão para salvar sua disponibilidade${detail}.`
          : `❌ Erro ao salvar sua disponibilidade${detail}. Tente novamente.`
      );
    } finally {
      setSavingPch(false);
    }
  };

  // Register do telefone com máscara
  const phoneField = register('phone');

  const formData = watch();

  const handleStartEdit = () => {
    reset(savedData);
    setSaveError('');
    setIsEditing(true);
    setSavedSuccess(false);
  };

  const handleCancelEdit = () => {
    reset(savedData);
    setSaveError('');
    setIsEditing(false);
  };

  const handleSaveEdit = async (data) => {
    if (!user?.id) return;
    setSaving(true);
    setSaveError('');

    try {
      // Se o e-mail mudou, envia verificação para o novo e-mail
      const emailChanged = data.email !== savedData.email;
      if (emailChanged && auth.currentUser) {
        await verifyBeforeUpdateEmail(auth.currentUser, data.email);
      }

      // DIDÁTICO [ETAPA 3.1]: Tanto a matrícula quanto a equipe escolhida no cadastro
      // são imutáveis pelo candidato após a inscrição (somente Admin pode alterar equipe/cargo).
      // O usuário atualiza apenas nome, telefone e e-mail.
      const firestoreData = {
        nome: data.name,
        telefone: data.phone,
      };

      if (!emailChanged) {
        firestoreData.email = data.email;
      }

      // Atualiza coleção users
      await updateDoc(doc(db, 'users', user.id), firestoreData);

      // Atualiza o estado global do usuário (AuthContext)
      setUser((prev) => ({
        ...prev,
        name: data.name,
        email: emailChanged ? prev.email : data.email, // Mantém antigo até confirmar
        telefone: data.phone,
      }));

      // Mantém o estado local sincronizado (reseta o input do email para o antigo se não confirmou ainda)
      const updatedSavedData = {
        ...data,
        matricula: savedData.matricula,
        team: savedData.team,
      };
      if (emailChanged) {
        updatedSavedData.email = savedData.email;
      }
      setSavedData(updatedSavedData);

      setIsEditing(false);
      setSavedSuccess(true);

      if (emailChanged) {
        setSavedSuccess('Dados salvos! Um link de verificação foi enviado para o novo e-mail (verifique também a sua caixa de SPAM). Seu e-mail será alterado no sistema apenas após a confirmação do link.');
      }

      setTimeout(() => setSavedSuccess(false), 10000);
    } catch (err) {
      // console.error('[ApplicationSummary] Erro ao salvar:', err);
      if (err.code === 'auth/requires-recent-login') {
        setSaveError('Para alterar o e-mail, faça logout e login novamente.');
      } else if (err.code === 'auth/email-already-in-use') {
        setSaveError('Este e-mail já está vinculado a outra conta.');
      } else {
        setSaveError('Erro ao salvar alterações. Tente novamente.');
      }
    } finally {
      setSaving(false);
    }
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
            {typeof savedSuccess === 'string'
              ? `✅ ${savedSuccess}`
              : '✅ Informações da sua inscrição salvas com sucesso!'}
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

          <form onSubmit={handleSubmit(handleSaveEdit)} className="flex flex-col gap-6">
            <div className="grid gap-5 md:grid-cols-2">

              {/* Nome Completo */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Nome Completo</span>
                {isEditing ? (
                  <>
                    <Input
                      {...register("name")}
                    />
                    {errors.name && <p className="mt-1 text-xs text-error">{errors.name.message}</p>}
                  </>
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
                  <>
                    <Input
                      type="email"
                      {...register("email")}
                    />
                    {errors.email && <p className="mt-1 text-xs text-error">{errors.email.message}</p>}
                  </>
                ) : (
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-text-primary text-base">
                    {formData.email}
                  </div>
                )}
              </div>

              {/* Matrícula (Imutável no Perfil) */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Matrícula / Registro</span>
                {isEditing ? (
                  <>
                    <Input
                      value={savedData.matricula}
                      disabled
                      className="opacity-70 cursor-not-allowed bg-card-secondary/40 font-bold"
                    />
                    <span className="text-[11px] text-text-secondary mt-1">
                      A matrícula institucional não pode ser alterada. Contate a gestão em caso de erro.
                    </span>
                  </>
                ) : (
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-text-primary text-base">
                    {formData.matricula}
                  </div>
                )}
              </div>

              {/* Equipe Desejada (Imutável pelo candidato após o cadastro) */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Equipe Desejada</span>
                {isEditing ? (
                  <>
                    <Input
                      value={getPseTeamOptionLabel(savedData.team)}
                      disabled
                      className="opacity-70 cursor-not-allowed bg-card-secondary/40 font-bold"
                    />
                    <span className="text-[11px] text-text-secondary mt-1">
                      A equipe escolhida no cadastro não pode ser alterada pelo candidato. Contate a Administração em caso de erro.
                    </span>
                  </>
                ) : (
                  <div className="rounded-xl border border-border/60 bg-background/60 p-3.5 font-bold text-primary text-base">
                    {getPseTeamOptionLabel(savedData.team || formData.team)}
                  </div>
                )}
              </div>

              {/* Telefone / WhatsApp */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Telefone / WhatsApp</span>
                {isEditing ? (
                  <>
                    <Input
                      name={phoneField.name}
                      ref={phoneField.ref}
                      onBlur={phoneField.onBlur}
                      onChange={(e) => {
                        const formatted = formatarTelefone(e.target.value);
                        setValue('phone', formatted, { shouldValidate: true });
                      }}
                      value={formData.phone}
                    />
                    {errors.phone && <p className="mt-1 text-xs text-error">{errors.phone.message}</p>}
                  </>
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
                  {dataInscricao}
                </div>
              </div>
            </div>

            {/* Ações / Botões do Rodapé */}
            <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-3 border-t border-border/70 pt-4">
              {saveError && (
                <p className="text-xs text-error font-medium flex-1">{saveError}</p>
              )}
              {isEditing ? (
                <div className="flex gap-3 sm:ml-auto">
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
                    disabled={saving}
                  >
                    {saving ? 'Salvando...' : '💾 Confirmar e Salvar'}
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleStartEdit}
                  className="sm:ml-auto"
                >
                  ✏️ Alterar Informações
                </Button>
              )}
            </div>
          </form>
        </Card>

        {/* Card da Grade Semanal de Disponibilidade (PCH — Etapa 05) */}
        <Card className="flex flex-col gap-5 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/70 pb-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-text-primary">
                  🗓️ Minha Disponibilidade Semanal (PCH)
                </h2>
                <Badge variant={pchSlots.length > 0 ? "success" : "warning"}>
                  {pchSlots.length > 0 ? `${pchSlots.length}h livres registradas` : "Preenchimento pendente"}
                </Badge>
              </div>
              <p className="text-sm text-text-secondary mt-1">
                Marque os horários em que você está livre para participarmos da sua Dinâmica em Grupo e Entrevista.
              </p>
            </div>
          </div>

          <PchScheduleGrid
            value={pchSlots}
            onChange={setPchSlots}
            slotModes={pchSlotModes}
            onSlotModesChange={setPchSlotModes}
            minWeekdayHours={PCH_MIN_WEEKDAY_HOURS}
          />

          {pchToast && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-success bg-success-light p-3.5 text-xs font-bold text-success"
            >
              {pchToast}
            </div>
          )}

          {pchError && (
            <div
              role="alert"
              className="rounded-xl border border-error/40 bg-error-light/30 p-3.5 text-xs font-bold text-error"
            >
              {pchError}
            </div>
          )}

          <div className="flex items-center justify-end border-t border-border/70 pt-4">
            <Button
              type="button"
              variant="primary"
              disabled={savingPch}
              onClick={handleSaveTraineePch}
            >
              {savingPch ? "Salvando horários..." : "💾 Salvar Disponibilidade"}
            </Button>
          </div>
        </Card>

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
