import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { Card } from '../../../components/ui/Card/Card'
import { Input } from '../../../components/ui/Input/Input'
import { Button } from '../../../components/ui/Button/Button'
import { IconButton } from '../../../components/ui/IconButton/IconButton' // 2. Importado o IconButton padrão

import { forgotPasswordSchema } from '../schemas/forgotPasswordSchema'

export function ForgotPassword() {
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onChange',
  })

  function BackArrowIcon() {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }


  function onSubmit(data) {
    // TODO: integrar envio de recuperação via Firebase
    alert('Enviado link para: ' + data.email)
  }

  return (
    <main className="min-h-screen bg-primary flex flex-col items-center justify-center px-4 py-8 relative">

      <div className="absolute top-4 left-4 md:top-6 md:left-6">
        <IconButton
          aria-label="Voltar para o Login"
          variant="secondary"
          onClick={() => navigate('/login')}
          className="h-10 w-10 shadow-sm"
        >
          <BackArrowIcon />
        </IconButton>
      </div>

      <div className="w-full max-w-md">
        <Card>
          <h2 className="text-2xl font-bold text-text-primary">Recuperar senha</h2>
          <p className="mt-2 text-sm text-text-secondary">Receba um link para redefinir sua senha</p>

          <form className="mt-6 grid gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">E-mail</span>
              <Input
                type="email"
                placeholder="seu@email.com"
                {...register('email')}
              />
              {errors.email && <p className="mt-1 text-xs text-error">{errors.email.message}</p>}
            </label>

            <Button type="submit" fullWidth>Enviar link</Button>

            <p className="mt-4 text-center text-sm text-text-secondary">
              <Link to="/login" className="hover:text-primary hover:underline transition-colors">
                Voltar para o Login
              </Link>
            </p>
          </form>
        </Card>
      </div>
    </main>
  )
}