import { ManagementWorkspacePage } from "../components/ManagementWorkspacePage";

export function AdminRoomsPage() {
  return (
    <ManagementWorkspacePage
      title="Sala"
      description="Gerencie salas, laboratorios e espacos utilizados nas atividades da plataforma, incluindo disponibilidade e uso operacional."
      helperText="Esta tela pode receber cards de ambientes, status de ocupacao e acoes administrativas de alocacao."
    />
  );
}
