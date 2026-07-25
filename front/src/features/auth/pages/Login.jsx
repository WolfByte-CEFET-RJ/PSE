import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Card } from '../../../components/ui/Card/Card'
import { Input } from '../../../components/ui/Input/Input'
import { Button } from '../../../components/ui/Button/Button'

export function Login() {
  const [matricula, setMatricula] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()

  function handleSubmit(e) {
    e.preventDefault()
    // Simula o login com sucesso e leva o usuário para a Home
    navigate('/home')
  }

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md flex flex-col gap-4">
        
        {/* Card do Formulário de Login */}
        <Card className="w-full">
          <h2 className="text-2xl font-bold text-text-primary">Entrar</h2>
          <p className="mt-2 text-sm text-text-secondary">Acesse sua conta para continuar</p>

          <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
            <label className="block">
              <span className="mb-2 text-xs font-semibold text-text-secondary">Matrícula</span>
              <Input
                type="text"
                placeholder="1234567ABC"
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                required
              />
            </label>

            <label className="block">
              <span className="mb-2 text-xs font-semibold text-text-secondary">Senha</span>
              <Input
                type="password"
                placeholder="Digite sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>

            <div className="flex items-center justify-end">
              <Link to="/forgot" className="text-sm text-primary hover:underline">
                Esqueci minha senha
              </Link>
            </div>

            <div className="mt-2">
              <Button type="submit" fullWidth>Entrar</Button>
            </div>
          </form>
        </Card>

        {/* Banner Promocional de Inscrição no PSE (Posicionado Embaixo) */}
        <div className="rounded-2xl border border-primary/30 bg-linear-to-r from-primary-light/60 via-white to-slate-50 p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold text-white uppercase">
              Inscrições Abertas
            </span>
            <span className="text-xs font-bold text-primary">PSE 2026</span>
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

      </div>
    </main>
  )
}