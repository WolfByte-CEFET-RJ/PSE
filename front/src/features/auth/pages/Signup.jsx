import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "../../../components/ui/Card/Card";
import { Input } from "../../../components/ui/Input/Input";
import { Button } from "../../../components/ui/Button/Button";
import { Select } from "../../../components/ui/Select/Select";

export function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [Matricula, setMatricula] = useState("");
  const [error, setError] = useState("");
  const [telefone, setTelefone] = useState("");
  const [neurodivergenteSelecionado, setNeurodivergenteSelecionado] =
    useState("");
  const [PCDSelecionado, setPCDSelecionado] = useState("");

  const PCDOptions = [
    { value: "sim", label: "Sim" },
    { value: "nao", label: "Não" },
  ];

  const neurodivergenteOptions = [
    { value: "TEA", label: "TEA" },
    { value: "TDAH", label: "TDAH" },
    { value: "Hiperatividade", label: "Hiperatividade" },
    { value: "outro", label: "Outro" },
    { value: "nao", label: "Não" },
  ];

  //dados mocados para o select de equipes
  const [team, setTeam] = useState("");
  const teams = [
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

  //dados mocados para select de genero
  const [generoSelecionado, setGeneroSelecionado] = useState("");
  const genero = [
    { value: "masculino", label: "Masculino" },
    { value: "feminino", label: "Feminino" },
    { value: "outro", label: "Outro" },
  ];

  function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (password.length < 6) {
      setError("A senha deve ter ao menos 6 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    // TODO: integrar com API de cadastro (fetch/axios)
    const payload = { name, email, password, matricula: Matricula, team };
    console.log("signup", payload);
    alert("Conta criada (simulação): " + email);
    // Opcional: redirecionar para "/login" após sucesso
  }

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <Card>
          <h2 className="text-2xl font-bold text-text-primary">Criar conta</h2>
          <p className="mt-2 text-sm text-text-secondary">
            Cadastre-se para acessar o sistema
          </p>

          <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                Nome
              </span>
              <Input
                type="text"
                placeholder="Seu nome completo"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                Matrícula
              </span>
              <Input
                type="text"
                placeholder="1234567ABC"
                value={Matricula}
                onChange={(e) => setMatricula(e.target.value)}
                required
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                Telefone
              </span>
              <Input
                type="text"
                placeholder="(00) 91234-5678"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                required
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                Neurodivergente
              </span>
              <Select
                options={neurodivergenteOptions}
                value={neurodivergenteSelecionado}
                onChange={(e) => setNeurodivergenteSelecionado(e.target.value)}
                required
                placeholder="Escolha sua condição"
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                PCD
              </span>
              <Select
                options={PCDOptions}
                value={PCDSelecionado}
                onChange={(e) => setPCDSelecionado(e.target.value)}
                required
                placeholder="Escolha sua condição"
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                Selecione a equipe que deseja integrar
              </span>
              <Select
                options={teams}
                value={team}
                onChange={(e) => setTeam(e.target.value)}
                required
                placeholder="Escolha uma equipe"
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                Gênero:
              </span>
              <Select
                options={genero}
                value={generoSelecionado}
                onChange={(e) => setGeneroSelecionado(e.target.value)}
                required
                placeholder="Escolha seu gênero"
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                E-mail
              </span>
              <Input
                type="email"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                Senha
              </span>
              <Input
                type="password"
                placeholder="Crie uma senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                Confirmar senha
              </span>
              <Input
                type="password"
                placeholder="Confirme sua senha"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </label>

            {error && <p className="text-sm text-error mt-1">{error}</p>}

            <div className="mt-2">
              <Button type="submit" fullWidth>
                Cadastre-se
              </Button>
            </div>

            <p className="mt-3 text-sm text-text-secondary">
              Já tem conta?{" "}
              <Link to="/login" className="text-primary hover:underline">
                Entrar
              </Link>
            </p>
          </form>
        </Card>
      </div>
    </main>
  );
}
