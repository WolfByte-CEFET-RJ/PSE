import { Card } from "../../ui/Card/Card";
import { Avatar } from "../../ui/Avatar/Avatar";
import { Badge } from "../../ui/Badge/Badge";
import { Button } from "../../ui/Button/Button";

// Este componente é responsável por mostrar uma Notificação.
// Ele é inteligente: muda seu formato dependendo se é para o Admin ou Trainee.
export function NotificationCard({
  title, // O título principal da notificação
  description, // O texto explicativo
  statusBadgeText, // Texto da etiquetinha
  statusBadgeVariant = "primary", // Cor da etiquetinha
  avatarInitials = "?", // Iniciais para a bolinha
  actions, // Espaço livre para injetar os botões que você quiser na página
}) {
  return (
    // Reutilizamos o componente Card para fazer a caixa branca principal
    <Card className="flex flex-col gap-4 hover:shadow-lg transition-shadow">
      
      {/* 1. CABEÇALHO DA NOTIFICAÇÃO (Avatar, Título e Etiqueta) */}
      <div className="flex items-start gap-4">
        {/* Avatar customizado com a cor do status para dar destaque visual */}
        <Avatar 
          initials={avatarInitials} 
          className={statusBadgeVariant === "warning" ? "bg-warning-light text-warning" : "bg-success-light text-success"}
        />
        
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-lg font-bold text-text-primary">
              {title}
            </h3>
            {/* Etiqueta colorida mostrando o status (Pendente/Confirmado) */}
            <Badge variant={statusBadgeVariant}>{statusBadgeText}</Badge>
          </div>
          <p className="mt-1 text-sm text-text-secondary leading-relaxed">
            {description}
          </p>
        </div>
      </div>

      {/* 2. ÁREA DE BOTÕES */}
      {/* Se a pessoa passar botões no 'actions', a gente renderiza eles aqui */}
      {actions && (
        <div className="flex items-center gap-3 mt-2 justify-end">
          {actions}
        </div>
      )}
      
    </Card>
  );
}
