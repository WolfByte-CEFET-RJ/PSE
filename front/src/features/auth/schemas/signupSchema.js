import { z } from 'zod'

export const signupSchema = z.object({
  name: z
    .string()
    .min(1, 'O nome é obrigatório.')
    .min(3, 'O nome deve ter ao menos 3 caracteres.'),

  dataNascimento: z
    .string()
    .min(1, 'A data de nascimento é obrigatória.')
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato inválido. Use YYYY-MM-DD.'),

  curso: z
    .string()
    .min(1, 'Informe uma matrícula com sigla válida ou selecione seu curso manualmente.'),

  periodo: z
    .string()
    .min(1, 'O período é obrigatório.'),

  matricula: z
    .string()
    .transform((val) => val.trim().toUpperCase())
    .pipe(
      z
        .string()
        .min(1, 'A matrícula é obrigatória.')
        .regex(
          /^\d{6,12}(?:[A-Z]{3,5})?$/,
          'Formato inválido. Ex: 1234567BCC, 1234567GPROD ou apenas números.'
        )
    ),

  telefone: z
    .string()
    .min(1, 'O telefone é obrigatório.')
    .regex(
      /^\(\d{2}\) \d{4,5}-\d{4}$/,
      'Formato inválido. Use (XX) XXXXX-XXXX.'
    ),

  neurodivergente: z
    .string()
    .min(1, 'Selecione uma opção.'),

  pcd: z
    .string()
    .min(1, 'Selecione uma opção.'),

  team: z
    .string()
    .min(1, 'Selecione uma equipe.'),

  genero: z
    .string()
    .min(1, 'Selecione um gênero.'),

  email: z
    .string()
    .min(1, 'O e-mail é obrigatório.')
    .regex(
      /^[a-zA-Z]+(\.[a-zA-Z]+)+(\.\d+)?@aluno\.cefet-rj\.br$/,
      'Use seu e-mail institucional (ex: nome.sobrenome.1@aluno.cefet-rj.br).'
    ),

  password: z
    .string()
    .min(6, 'A senha deve ter ao menos 6 caracteres.'),

  confirmPassword: z
    .string()
    .min(1, 'Confirme sua senha.'),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'As senhas não coincidem.',
  path: ['confirmPassword'],
})
