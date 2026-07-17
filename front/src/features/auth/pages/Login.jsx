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
    // TODO: integrar com backend / auth

    // Simula o login com sucesso e leva o usuário para a Home
    navigate('/home')
  }

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <Card className="mx-auto">
          <h2 className="text-2xl font-bold text-text-primary">Entrar</h2>
          <p className="mt-2 text-sm text-text-secondary">Acesse sua conta para continuar</p>

          <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
            <label className="block">
              <span className="mb-2 text-xs font-semibold text-text-secondary">Matrícula</span>
              <Input
                type="matricula"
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

            <div className="flex items-center justify-between">
              <Link to="/forgot" className="text-sm text-primary hover:underline">Esqueci minha senha</Link>
              <Link to="/signup" className="text-sm text-text-secondary hover:underline">Criar conta</Link>
            </div>

            <div className="mt-2">
              <Button type="submit" fullWidth>Entrar</Button>
            </div>
          </form>
        </Card>
      </div>
    </main>
  )
}