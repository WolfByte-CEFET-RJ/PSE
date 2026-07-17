import { ManagementWorkspacePage } from "../components/ManagementWorkspacePage";

export function AdminUsersPage() {
  return (
    <ManagementWorkspacePage
      title="Usuarios"
      description="Central para visualizar, organizar e administrar usuarios da plataforma, perfis de acesso e acoes operacionais."
      helperText="Esta pagina pode evoluir para cards de usuario, filtros por perfil, busca e acoes como editar, ativar ou desativar acessos."
    />
  );
}
