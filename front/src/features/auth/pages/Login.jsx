import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Card } from '../../../components/ui/Card/Card'
import { Input } from '../../../components/ui/Input/Input'
import { PasswordInput } from '../../../components/ui/Input/PasswordInput'
import { Button } from '../../../components/ui/Button/Button'
// Importa a função de login real e o dicionário de erros do Firebase
import { fazerLogin, ERROS_FIREBASE } from '../../../app/services/authService'
import { formatPseEdition } from '../../../app/services/pseService'
import { useAuth } from '../../../app/auth/AuthContext'
import { loginSchema } from '../schemas/loginSchema'
import logo from '../../../assets/logo.svg'

export function Login() {
  const { activePse, user } = useAuth();
  const [firebaseError, setFirebaseError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const isPseOpen = activePse && activePse.activeStageId === 'inscricao';
  // Puxa o nome direto do banco (ex: "PSE 2026.2"). Se não houver nenhum rodando, fica vazio.
  const currentEditionName = activePse?.nome ? `${activePse?.nome} • Edição ${formatPseEdition(activePse?.edition)}` : '';


  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
  })

  // Se já existir uma sessão ativa, redireciona para a tela de escolha de visão (sem pedir login/senha novamente)
  useEffect(() => {
    if (user) {
      navigate('/selecionar-visao', { replace: true });
    }
  }, [user, navigate]);

  // Função assíncrona: espera a resposta do Firebase antes de continuar
  async function onSubmit(data) {
    setFirebaseError('')
    setLoading(true)

    try {
      // Chama a função real de login do authService.js
      await fazerLogin(data.email, data.password)

      // Deu tudo certo! Redireciona para a tela de escolha de visão
      navigate('/selecionar-visao', { replace: true })

    } catch (erro) {
      // Traduz o código de erro técnico do Firebase para PT-BR
      const mensagem = ERROS_FIREBASE[erro.code] || 'Erro ao fazer login. Tente novamente.'
      setFirebaseError(mensagem)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-primary flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md flex flex-col gap-4">

        {/* LOGO DA EJ */}
        <div className="flex justify-center mb-2">
          <img src={logo} alt="Logo Dream" className="h-28" />
        </div>

        {/* Card do Formulário de Login */}
        <Card className="w-full">
          <h2 className="text-2xl font-bold text-text-primary">Entrar</h2>
          <p className="mt-2 text-sm text-text-secondary">Acesse sua conta para continuar</p>

          <form className="mt-6 grid gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <label className="block">
              <span className="mb-2 text-xs font-semibold text-text-secondary">E-mail</span>
              <Input
                type="email"
                placeholder="seu@email.com"
                {...register('email')}
              />
              {errors.email && <p className="mt-1 text-xs text-error">{errors.email.message}</p>}
            </label>

            <label className="block">
              <span className="mb-2 text-xs font-semibold text-text-secondary">Senha</span>
              <PasswordInput
                placeholder="Digite sua senha"
                {...register('password')}
              />
              {errors.password && <p className="mt-1 text-xs text-error">{errors.password.message}</p>}
            </label>

            <div className="flex items-center justify-end">
              <Link to="/forgot" className="text-sm text-primary hover:underline">
                Esqueci minha senha
              </Link>
            </div>

            {/* Exibe mensagem de erro se o login falhar */}
            {firebaseError && <p className="text-sm text-error">{firebaseError}</p>}

            <div className="mt-2">
              {/* Botão fica desabilitado enquanto aguarda resposta do Firebase */}
              <Button type="submit" fullWidth disabled={loading}>
                {loading ? 'Entrando...' : 'Entrar'}
              </Button>
            </div>
          </form>
        </Card>

        {/* ============================================================ */}
        {/* BANNER 1: SE AS INSCRIÇÕES ESTIVEREM ABERTAS                  */}
        {/* ============================================================ */}
        {isPseOpen ? (
          <div className="rounded-2xl border border-primary/30 bg-linear-to-r from-primary-light/60 via-white to-slate-50 p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold text-white uppercase">
                Inscrições Abertas
              </span>
              <span className="text-xs font-bold text-primary">{currentEditionName}</span>
            </div>
            <h3 className="mt-2 text-lg font-bold text-text-primary">
              Quer fazer parte da nossa equipe?
            </h3>
            <p className="mt-1 text-xs text-text-secondary">
              Inscreva-se no Processo Seletivo e venha transformar ideias em projetos reais.
            </p>
            <Button
              type="button"
              className="mt-3 text-xs font-bold"
              onClick={() => navigate('/signup')}
            >
              Quero me Inscrever 🚀
            </Button>
          </div>
        ) : (
          /* ============================================================ */
          /* BANNER 2: SE AS INSCRIÇÕES ESTIVEREM ENCERRADAS (FECHADAS)  */
          /* ============================================================ */
          <div className="rounded-2xl border border-border/80 bg-surface-muted/60 p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-surface-muted border border-border px-2.5 py-0.5 text-[10px] font-bold text-text-secondary uppercase">
                Inscrições Encerradas
              </span>
              {currentEditionName && (<span className="text-xs font-bold text-text-secondary">{currentEditionName}</span>)}
            </div>
            <h3 className="mt-2 text-base font-bold text-text-primary">
              Período de Inscrições para o PSE Finalizado
            </h3>
            <p className="mt-1 text-xs text-text-secondary leading-relaxed">
              O período para novas candidaturas {currentEditionName ? `no ${currentEditionName}` : ''} foi encerrado. Candidatos já inscritos e membros da equipe podem acessar normalmente pelo formulário acima.
            </p>
          </div>
        )}

      </div>
    </main>
  )
}
