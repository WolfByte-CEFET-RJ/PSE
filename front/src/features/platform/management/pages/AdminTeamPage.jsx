import { ManagementWorkspacePage } from "../components/ManagementWorkspacePage";

export function AdminTeamPage() {
  return (
    <ManagementWorkspacePage
      title="Equipe"
      description="Area voltada para estrutura interna da equipe, distribuicao de membros, papeis e organizacao de grupos de trabalho."
      helperText="Aqui podem entrar cards de equipe, atribuicoes por area, composicao de grupos e acoes de gerenciamento."
    />
  );
}
