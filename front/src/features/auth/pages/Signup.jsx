import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Card } from "../../../components/ui/Card/Card";
import { Input } from "../../../components/ui/Input/Input";
import { Button } from "../../../components/ui/Button/Button";
import { Select } from "../../../components/ui/Select/Select";
// Importa a função de cadastro real e o dicionário de erros do Firebase
import { cadastrarUsuario, ERROS_FIREBASE } from "../../../app/services/authService";

export function Signup() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [Matricula, setMatricula] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false); // Controla o estado de envio do formulário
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

  // Função assíncrona: precisa de async/await porque o Firebase
  // leva alguns milissegundos para criar a conta na nuvem
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Validações locais antes de chamar o Firebase
    if (password.length < 6) {
      setError("A senha deve ter ao menos 6 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true); // Desabilita o botão para evitar duplo clique

    try {
      // Chama a função real do Firebase (criada no authService.js)
      // Ela cria a conta no Auth E salva o perfil no Firestore
      await cadastrarUsuario({
        name,
        email,
        password,
        matricula:       Matricula,
        telefone,
        team,
        genero:          generoSelecionado,
        pcd:             PCDSelecionado,
        neurodivergente: neurodivergenteSelecionado,
      });

      // Deu tudo certo! Redireciona para a tela de login
      navigate('/login');

    } catch (erro) {
      // Traduz o erro técnico do Firebase para uma mensagem amigável em PT-BR
      const mensagem = ERROS_FIREBASE[erro.code] || 'Erro ao criar conta. Tente novamente.';
      setError(mensagem);
    } finally {
      // Sempre reativa o botão, seja sucesso ou erro
      setLoading(false);
    }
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
              {/* O botão fica desabilitado enquanto o Firebase processa o cadastro */}
              <Button type="submit" fullWidth disabled={loading}>
                {loading ? 'Criando conta...' : 'Cadastre-se'}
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
