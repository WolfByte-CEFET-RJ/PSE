export const candidateProgressMock = {
  title: 'Seu Processo Seletivo',
  steps: [
    {
      id: 'registration',
      title: 'Inscricao',
      description: 'Cadastro e envio inicial das informacoes do candidato.',
      status: 'completed',
      route: '/registration',
    },
    {
      id: 'group-dynamics',
      title: 'Dinamica em Grupo',
      description: 'Avaliacao colaborativa com foco em comunicacao e resolucao.',
      status: 'completed',
      route: '/dinamicas',
    },
    {
      id: 'interview',
      title: 'Entrevista',
      description: 'Conversa individual com a equipe responsavel pela vaga.',
      status: 'current',
      route: '/entrevistas',
    },
    {
      id: 'case',
      title: 'Case',
      description: 'Etapa final com desafio pratico e apresentacao.',
      status: 'upcoming',
      route: '/case',
    },
  ],
  nextActivity: {
    title: 'Entrevista com lideranca',
    date: '28 de maio',
    time: '14:00',
    location: 'Sala 03 - Bloco A',
  },
  actionLabel: 'Abrir etapa',
};
