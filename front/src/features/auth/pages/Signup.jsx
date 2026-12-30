import { useState, useEffect, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card } from "../../../components/ui/Card/Card";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Input } from "../../../components/ui/Input/Input";
import { PasswordInput } from "../../../components/ui/Input/PasswordInput";
import { Button } from "../../../components/ui/Button/Button";
import { Select } from "../../../components/ui/Select/Select";
import { cadastrarUsuario, ERROS_FIREBASE } from "../../../app/services/authService";
import { formatPseEdition } from "../../../app/services/pseService";
import { PSE_TEAM_OPTIONS } from "../../../app/config/pseTeams";
import {
  CURSOS_CEFET_OPTIONS,
  identificarCursoPorMatricula,
  normalizarMatricula,
} from "../../../app/config/cursosCefet";
import { useAuth } from "../../../app/auth/AuthContext";
import { signupSchema } from "../schemas/signupSchema";
import logo from "../../../assets/logo.svg";

export function Signup() {
  const navigate = useNavigate();
  const { activePse, user } = useAuth();
  const [firebaseError, setFirebaseError] = useState("");
  const [loading, setLoading] = useState(false);

  const isPseOpen = activePse && activePse.activeStageId === 'inscricao';
  const currentEdition = activePse?.edition ? formatPseEdition(activePse.edition) : "0.0";
  const pseName = activePse?.nome || `Processo Seletivo Estudantil (Edição ${currentEdition})`;

  const {
    register,
    handleSubmit,
    watch,
    trigger,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: { curso: '' },
    mode: 'onChange',
  });

  function BackArrowIcon() {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }


  // Identificação automática do curso a partir da matrícula (local, zero leituras no Firestore)
  const matriculaValue = watch('matricula') ?? '';
  const deteccaoCurso = useMemo(
    () => identificarCursoPorMatricula(matriculaValue),
    [matriculaValue]
  );
  const lastAutoCursoRef = useRef(null);

  useEffect(() => {
    if (deteccaoCurso.curso) {
      lastAutoCursoRef.current = deteccaoCurso.curso;
      setValue('curso', deteccaoCurso.curso, { shouldValidate: true });
    } else if (lastAutoCursoRef.current) {
      // Se o aluno tinha um curso detectado automaticamente e alterou/apagou a matrícula,
      // limpa o campo para evitar envio de curso desatualizado.
      lastAutoCursoRef.current = null;
      setValue('curso', '', { shouldValidate: Boolean(matriculaValue.trim()) });
    }
  }, [deteccaoCurso.curso, matriculaValue, setValue]);

  const showManualCursoFallback =
    deteccaoCurso.needsManualFallback || (!deteccaoCurso.curso && Boolean(errors.curso));

  // Revalida o campo confirmPassword apenas quando ele já tiver algum valor digitado
  const passwordValue = watch('password');
  const confirmPasswordValue = watch('confirmPassword');
  useEffect(() => {
    if (confirmPasswordValue) {
      trigger('confirmPassword');
    }
  }, [passwordValue, confirmPasswordValue, trigger]);

  // Se já estiver logado, redireciona para a Home
  useEffect(() => {
    if (user) {
      navigate('/home');
    }
  }, [user, navigate]);

  const PCDOptions = [
    { value: "sim", label: "Sim" },
    { value: "nao", label: "Não" },
  ];

  const neurodivergenteOptions = [
    { value: "nao", label: "Não" },
    { value: "TEA", label: "TEA" },
    { value: "TDAH", label: "TDAH" },
    { value: "Hiperatividade", label: "Hiperatividade" },
    { value: "outro", label: "Outro" },
  ];

  // DIDÁTICO [ETAPA 3.1]: Importa a lista única de subequipes abertas do PSE
  // (WolfByte e WolfBotz) centralizada em src/app/config/pseTeams.js.
  const teams = PSE_TEAM_OPTIONS;

  const genero = [
    { value: "masculino", label: "Masculino" },
    { value: "feminino", label: "Feminino" },
    { value: "outro", label: "Outro" },
  ];

  // Máscara de telefone: formata automaticamente enquanto digita
  function formatarTelefone(valor) {
    const digitos = valor.replace(/\D/g, '').slice(0, 11);
    if (digitos.length === 0) return '';
    if (digitos.length <= 2) return `(${digitos}`;
    if (digitos.length <= 7) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  }

  // Guarda o register do telefone para interceptar o onChange com a máscara
  const telefoneField = register('telefone');

  // Função assíncrona: precisa de async/await porque o Firebase
  // leva alguns milissegundos para criar a conta na nuvem
  async function onSubmit(data) {
    setFirebaseError("");
    setLoading(true);

    try {
      const matriculaNormalizada = normalizarMatricula(data.matricula);
      const cursoFinal = identificarCursoPorMatricula(matriculaNormalizada).curso || data.curso;

      // Chama a função real do Firebase (criada no authService.js)
      // Ela cria a conta no Auth E salva o perfil no Firestore
      await cadastrarUsuario({
        name: data.name,
        email: data.email,
        password: data.password,
        matricula: matriculaNormalizada,
        telefone: data.telefone,
        team: data.team,
        genero: data.genero,
        pcd: data.pcd,
        neurodivergente: data.neurodivergente,
        dataNascimento: data.dataNascimento,
        curso: cursoFinal,
        periodo: data.periodo,
        edition: activePse.edition,
      });

      // Deu tudo certo! Redireciona para a tela de login
      navigate('/login');

    } catch (erro) {
      // Traduz o erro técnico do Firebase para uma mensagem amigável em PT-BR
      // console.log(erro);
      let mensagem = ERROS_FIREBASE[erro.code] || 'Erro ao criar conta. Tente novamente.';

      // NOVO: Dica amigável para quem está tentando se re-inscrever
      if (erro.code === 'auth/wrong-password') {
        mensagem = "Identificamos que você já possui uma conta! Para se re-inscrever, a senha precisa ser a mesma da conta original. Caso não lembre, clique em 'Entrar' e vá em 'Esqueci minha senha'.";
      }
      setFirebaseError(mensagem);
    } finally {
      // Sempre reativa o botão, seja sucesso ou erro
      setLoading(false);
    }
  }

  return (
      <main className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-[60%_40%] bg-white">
        {/* ============================================================ */}
        {/* PAINEL ESQUERDO (AZUL): Logo, CTA e fundo com curvas         */}
        {/* ============================================================ */}
        <aside className="relative overflow-hidden bg-primary text-white flex flex-col items-center justify-center px-6 py-10 lg:py-12 lg:min-h-screen lg:sticky lg:top-0 lg:h-screen">
          {/* Formas decorativas sutis no fundo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-black/10"
          />

          {/* Link de voltar no topo esquerdo */}
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="absolute top-5 left-5 z-10 inline-flex items-center gap-1.5 text-sm font-medium text-white/90 hover:text-white transition cursor-pointer"
          >
            <span aria-hidden="true">&lt;</span>
            <span>Voltar para o Login</span>
          </button>

            {/* Conteúdo centralizado com os textos originais */}
            <div className="relative z-10 flex flex-col items-center lg:items-start text-center lg:text-left gap-4 max-w-md mt-6 lg:mt-0">
              <img
                src={logo}
                alt="Logo IEEE CEFET"
                className="h-24 lg:h-40 w-auto object-contain"
              />
                <span className="inline-flex w-fit rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                  {isPseOpen ? `Edição ${currentEdition} • Inscrições Abertas` : `Edição ${currentEdition}`}
                </span>
                <h1 className="text-3xl lg:text-4xl font-bold leading-tight">
                  Ramo Estudantil IEEE CEFET/RJ
                </h1>
                  <p className="text-sm text-white/85 leading-relaxed">
                    {pseName} — preencha seus dados ao lado para criar sua conta e acompanhar todas as etapas do processo seletivo.
                  </p>
                </div>
              </aside>

              {/* ============================================================ */}
              {/* PAINEL DIREITO (BRANCO): Formulário em tela limpa            */}
              {/* ============================================================ */}
              <section className="flex flex-col items-center justify-center px-6 py-10 lg:px-16 lg:py-12 bg-white">
                <div className="w-full max-w-md flex flex-col gap-4">

                  {/* ============================================================ */}
                  {/* SE AS INSCRIÇÕES ESTIVEREM ENCERRADAS                        */}
                  {/* ============================================================ */}
                  {!isPseOpen ? (
                    <Card className="w-full p-6 text-center flex flex-col items-center gap-4 border-border shadow-xs">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-text-secondary border border-border text-2xl">
                        🔒
                      </div>

                      <div>
                        <span className="rounded-full bg-surface-muted border border-border px-3 py-1 text-[11px] font-bold text-text-secondary uppercase">
                          Edição {currentEdition} • Inscrições Encerradas
                        </span>
                        <h2 className="mt-3 text-2xl font-bold text-text-primary">
                          Período de Inscrições Finalizado
                        </h2>
                        <p className="mt-2 text-xs text-text-secondary leading-relaxed">
                          O período de novas candidaturas para o <strong>{pseName}</strong> está encerrado.
                        </p>
                        <p className="mt-2 text-xs text-text-secondary leading-relaxed">
                          Se você já realizou sua inscrição a tempo, acesse sua conta para acompanhar o andamento das etapas.
                        </p>

                      </div>

                      <Button
                        type="button"
                        fullWidth
                        className="mt-2 shadow-xs"
                        onClick={() => navigate('/login')}
                      >
                        🔑 Acessar Minha Conta no Login ➔
                      </Button>
                    </Card>
                  ) : (
                    /* ============================================================ */
                    /* SE AS INSCRIÇÕES ESTIVEREM ABERTAS: FORMULÁRIO COMPLETO     */
                    /* ============================================================ */
                    <div className="w-full">
                      <h2 className="text-2xl lg:text-3xl font-bold text-primary text-center">
                        Criar conta
                      </h2>
                      <p className="mt-1.5 text-sm text-text-secondary text-center">
                        {pseName}
                      </p>

                      <form className="mt-6 grid gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Nome
                          </span>
                          <Input
                            type="text"
                            placeholder="Seu nome completo"
                            {...register("name")}
                          />
                          {errors.name && <p className="mt-1 text-xs text-error">{errors.name.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            E-mail
                          </span>
                          <Input
                            type="email"
                            placeholder="nome.sobrenome@aluno.cefet-rj.br"
                            {...register("email")}
                          />
                          {errors.email && <p className="mt-1 text-xs text-error">{errors.email.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Senha
                          </span>
                          <PasswordInput
                            placeholder="Crie uma senha"
                            {...register("password")}
                          />
                          {errors.password && <p className="mt-1 text-xs text-error">{errors.password.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Confirmar senha
                          </span>
                          <PasswordInput
                            placeholder="Confirme sua senha"
                            {...register("confirmPassword")}
                          />
                          {errors.confirmPassword && <p className="mt-1 text-xs text-error">{errors.confirmPassword.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Data de Nascimento
                          </span>
                          <Input
                            type="date"
                            {...register("dataNascimento")}
                          />
                          {errors.dataNascimento && <p className="mt-1 text-xs text-error">{errors.dataNascimento.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Gênero:
                          </span>
                          <Select
                            options={genero}
                            placeholder="Escolha seu gênero"
                            {...register("genero")}
                          />
                          {errors.genero && <p className="mt-1 text-xs text-error">{errors.genero.message}</p>}
                        </label>

                        <div>
                          <label className="block">
                            <span className="mb-2 text-xs font-semibold text-text-secondary">
                              Matrícula
                            </span>
                            <Input
                              type="text"
                              placeholder="Ex: 1234567BCC ou 1234567GPROD"
                              {...register("matricula")}
                            />
                          </label>
                          {errors.matricula && (
                            <p className="mt-1 text-xs text-error">{errors.matricula.message}</p>
                          )}

                          {/* Feedback visual imediato do curso identificado automaticamente */}
                          {deteccaoCurso.curso && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5" role="status" aria-live="polite">
                              <Badge variant="success" className="text-[11px]">
                                ✅ Curso identificado: {deteccaoCurso.curso}
                              </Badge>
                              <span className="text-[11px] text-text-secondary">
                                ({deteccaoCurso.sigla})
                              </span>
                            </div>
                          )}

                          {/* Fallback manual exibido apenas para matrículas antigas (só números) ou siglas desconhecidas */}
                          {showManualCursoFallback && (
                            <label className="mt-3 block">
                              <span className="mb-1.5 block text-xs font-semibold text-text-secondary">
                                Curso (seleção manual)
                              </span>
                              <p className="mb-1.5 text-[11px] text-text-secondary">
                                {deteccaoCurso.sigla
                                  ? `Sigla "${deteccaoCurso.sigla}" não reconhecida. Selecione seu curso abaixo.`
                                  : "Não foi possível identificar o curso pela matrícula. Selecione abaixo (ou digite a sigla no final da matrícula)."}
                              </p>
                              <Select
                                options={CURSOS_CEFET_OPTIONS}
                                placeholder="Selecione seu curso"
                                {...register("curso")}
                              />
                              {errors.curso && (
                                <p className="mt-1 text-xs text-error">{errors.curso.message}</p>
                              )}
                            </label>
                          )}
                        </div>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Período Atual:
                          </span>
                          <Input
                            type="text"
                            placeholder="Ex: 3"
                            {...register("periodo")}
                          />
                          {errors.periodo && <p className="mt-1 text-xs text-error">{errors.periodo.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Telefone
                          </span>
                          <Input
                            type="text"
                            placeholder="(00) 91234-5678"
                            maxLength={15}
                            {...telefoneField}
                            onChange={(e) => {
                              e.target.value = formatarTelefone(e.target.value);
                              telefoneField.onChange(e);
                            }}
                          />
                          {errors.telefone && <p className="mt-1 text-xs text-error">{errors.telefone.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Neurodivergente
                          </span>
                          <Select
                            options={neurodivergenteOptions}
                            placeholder="Escolha sua condição"
                            {...register("neurodivergente")}
                          />
                          {errors.neurodivergente && <p className="mt-1 text-xs text-error">{errors.neurodivergente.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            PCD
                          </span>
                          <Select
                            options={PCDOptions}
                            placeholder="Escolha sua condição"
                            {...register("pcd")}
                          />
                          {errors.pcd && <p className="mt-1 text-xs text-error">{errors.pcd.message}</p>}
                        </label>

                        <label>
                          <span className="mb-2 text-xs font-semibold text-text-secondary">
                            Selecione a equipe que deseja integrar
                          </span>
                          <Select
                            options={teams}
                            placeholder="Escolha uma equipe"
                            {...register("team")}
                          />
                          {errors.team && <p className="mt-1 text-xs text-error">{errors.team.message}</p>}
                        </label>

                        {firebaseError && <p className="text-sm text-error mt-1">{firebaseError}</p>}

                        <div className="mt-2">
                          <Button type="submit" fullWidth disabled={loading}>
                            {loading ? 'Criando conta...' : 'Cadastre-se'}
                          </Button>
                        </div>

                        <p className="mt-3 text-sm text-text-secondary text-center">
                          Já tem conta?{" "}
                          <Link to="/login" className="text-primary hover:underline">
                            Entrar
                          </Link>
                        </p>
                      </form>
                    </div>
                  )}
                </div>
              </section>
            </main>
            );
}
