import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, query, collection, where, limit, serverTimestamp } from "firebase/firestore";
import { verifyBeforeUpdateEmail } from "firebase/auth";
import { auth, db } from "../../../app/services/firebase";
import { DashboardHeader } from "../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { IconButton } from "../../../components/ui/IconButton/IconButton";
import { navigationItems } from "../../../app/config/navigation";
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
  matricula: z
    .string()
    .min(1, 'A matrícula é obrigatória.')
    .regex(
      /^\d{7}[A-Za-z]{3,4}$/,
      'Formato inválido. (ex: 1234567BCC).'
    ),
  team: z.string().min(1, 'Selecione uma equipe.'),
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

const teamOptions = [
  { value: "WolfByteIA", label: "WolfByte - IA" },
  { value: "WolfByteWeb", label: "WolfByte - Web" },
  { value: "WolfByteHardware", label: "WolfByte - Hardware" },
  { value: "WolfByteGames", label: "WolfByte - Games" },
  { value: "FotonWolf", label: "FótonWolf" },
  { value: "RocketWolf", label: "RocketWolf" },
  { value: "WolfPower", label: "WolfPower" },
  { value: "Gestão", label: "Gestão" },
  { value: "SocialWolf", label: "SocialWolf" },
  { value: "WIE", label: "WIE" },
  { value: "WolfBotzSeguidorDeLinha", label: "WolfBotz - Seguidor de Linha" },
  { value: "WolfBotzCombate", label: "WolfBotz - Combate" },
  { value: "WolfBotzMiniSumo", label: "WolfBotz - Mini Sumô" },
];

export function ApplicationSummaryPage() {
  const navigate = useNavigate();
  const { user, setUser } = useAuth();

  const [isEditing, setIsEditing] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [appId, setAppId] = useState(null);
  const [applicationDate, setApplicationDate] = useState(null);

  // Puxa dados reais do usuário logado; template só se o campo não existir
  const [savedData, setSavedData] = useState({
    name: user?.nome || user?.name || "",
    email: user?.email || "",
    matricula: user?.matricula || "",
    team: "", // Virá da coleção applications
    phone: user?.telefone || "",
  });

  // Formata a data de inscrição a partir do campo inscritoEm da application ou criadoEm salvo no Firestore
  const dataInscricao = (() => {
    const dataRef = applicationDate || user?.criadoEm;
    if (!dataRef) return 'Data não disponível';
    // Se for string ISO (cadastros antigos)
    if (typeof dataRef === 'string') {
      return new Date(dataRef).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
    }
    // Se for Timestamp do Firebase (cadastros novos)
    if (dataRef.toDate) {
      return dataRef.toDate().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
    }
    return 'Data inválida';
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

  // Busca a inscrição na coleção applications
  useEffect(() => {
    if (user?.id) {
      const fetchApp = async () => {
        const q = query(collection(db, 'applications'), where('userId', '==', user.id), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const appDoc = snap.docs[0];
          setAppId(appDoc.id);
          const appData = appDoc.data();

          if (appData.inscritoEm) {
            setApplicationDate(appData.inscritoEm);
          }

          const newSavedData = {
            ...savedData,
            team: appData.equipeDesejada || "",
          };
          setSavedData(newSavedData);
          reset(newSavedData);
        }
      };
      fetchApp();
    }
  }, [user]);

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
      // DIDÁTICO: Verifica se a matrícula mudou consultando a tabela espelho (/public_matriculas)
      // em vez da coleção /users, pois /users é protegida pela LGPD contra leitura entre candidatos.
      const matriculaChanged = data.matricula !== savedData.matricula;
      if (matriculaChanged) {
        const matSnap = await getDoc(doc(db, 'public_matriculas', data.matricula));
        if (matSnap.exists() && matSnap.data()?.userId !== user.id) {
          setSaveError('Já existe um e-mail vinculado a essa matrícula.');
          setSaving(false);
          return;
        }
      }

      // Se o e-mail mudou, envia verificação para o novo e-mail
      const emailChanged = data.email !== savedData.email;
      if (emailChanged && auth.currentUser) {
        await verifyBeforeUpdateEmail(auth.currentUser, data.email);
      }

      // Persiste no Firestore (NÃO atualiza o e-mail no Firestore ainda se mudou, aguarda verificação)
      const firestoreData = {
        nome: data.name,
        matricula: data.matricula,
        telefone: data.phone,
      };

      if (!emailChanged) {
        firestoreData.email = data.email;
      }

      // Atualiza coleção users
      await updateDoc(doc(db, 'users', user.id), firestoreData);

      // DIDÁTICO: Mantém a tabela espelho /public_matriculas sincronizada caso o candidato troque a matrícula
      if (matriculaChanged) {
        await setDoc(doc(db, 'public_matriculas', data.matricula), {
          userId: user.id,
          criadoEm: serverTimestamp(),
        });
        if (savedData.matricula) {
          try {
            const oldMatRef = doc(db, 'public_matriculas', savedData.matricula);
            const oldMatSnap = await getDoc(oldMatRef);
            if (oldMatSnap.exists() && oldMatSnap.data()?.userId === user.id) {
              await deleteDoc(oldMatRef);
            }
          } catch (_err) {
            // Ignora caso a matrícula antiga não estivesse registrada no espelho
          }
        }
      }

      // Atualiza coleção applications com a nova equipe e retorna o status para pendente
      if (appId) {
        await updateDoc(doc(db, 'applications', appId), {
          equipeDesejada: data.team,
          status: 'pendente'
        });
      }

      // Atualiza o estado global do usuário (AuthContext)
      setUser((prev) => ({
        ...prev,
        name: data.name,
        email: emailChanged ? prev.email : data.email, // Mantém antigo até confirmar
        matricula: data.matricula,
        teams: [data.team],
        telefone: data.phone,
      }));

      // Mantém o estado local sincronizado (reseta o input do email para o antigo se não confirmou ainda)
      const updatedSavedData = { ...data };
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

              {/* Matrícula */}
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase text-text-secondary mb-1.5">Matrícula / Registro</span>
                {isEditing ? (
                  <>
                    <Input
                      {...register("matricula")}
                    />
                    {errors.matricula && <p className="mt-1 text-xs text-error">{errors.matricula.message}</p>}
                  </>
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
                  <>
                    <Select
                      options={teamOptions}
                      {...register("team")}
                    />
                    {errors.team && <p className="mt-1 text-xs text-error">{errors.team.message}</p>}
                  </>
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

      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}

