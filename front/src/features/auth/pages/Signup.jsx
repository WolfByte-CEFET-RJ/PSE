import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card } from "../../../components/ui/Card/Card";
import { Input } from "../../../components/ui/Input/Input";
import { PasswordInput } from "../../../components/ui/Input/PasswordInput";
import { Button } from "../../../components/ui/Button/Button";
import { Select } from "../../../components/ui/Select/Select";
import { teamOptions } from "../data/teams";
// Importa a função de cadastro real e o dicionário de erros do Firebase
import { cadastrarUsuario, ERROS_FIREBASE } from "../../../app/services/authService";
import { signupSchema } from "../schemas/signupSchema";

export function Signup() {
  const navigate = useNavigate();
  const [firebaseError, setFirebaseError] = useState("");
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    trigger,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(signupSchema),
    mode: 'onChange',
  });

  // Revalida o campo confirmPassword sempre que a senha muda
  const passwordValue = watch('password');
  useEffect(() => {
    trigger('confirmPassword');
  }, [passwordValue, trigger]);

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
      // Chama a função real do Firebase (criada no authService.js)
      // Ela cria a conta no Auth E salva o perfil no Firestore
      await cadastrarUsuario({
        name:            data.name,
        email:           data.email,
        password:        data.password,
        matricula:       data.matricula,
        telefone:        data.telefone,
        team:            data.team,
        genero:          data.genero,
        pcd:             data.pcd,
        neurodivergente: data.neurodivergente,
      });

      // Deu tudo certo! Redireciona para a tela de login
      navigate('/login');

    } catch (erro) {
      // Traduz o erro técnico do Firebase para uma mensagem amigável em PT-BR
      const mensagem = ERROS_FIREBASE[erro.code] || 'Erro ao criar conta. Tente novamente.';
      setFirebaseError(mensagem);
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
                Matrícula
              </span>
              <Input
                type="text"
                placeholder="1234567ABC"
                {...register("matricula")}
              />
              {errors.matricula && <p className="mt-1 text-xs text-error">{errors.matricula.message}</p>}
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

            <label>
              <span className="mb-2 text-xs font-semibold text-text-secondary">
                E-mail
              </span>
              <Input
                type="email"
                placeholder="seu@email.com"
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

            {firebaseError && <p className="text-sm text-error mt-1">{firebaseError}</p>}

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
