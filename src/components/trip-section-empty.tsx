import { AppButton } from "@/src/components/ui/buttons";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";

export function TripSectionEmpty({
  icon,
  title,
  description,
  onlineOnly,
  action,
  onClick,
  className = "",
}: {
  icon: ReactNode;
  title: ReactNode;
  description: ReactNode;
  onlineOnly?: boolean;
  action?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <article
      className={`card empty-state trip-section-empty ${className}`.trim()}
    >
      <span className="empty-icon" aria-hidden="true">
        {icon}
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && onClick && (
        <AppButton
          onlineOnly={onlineOnly}
          variant="primary"
          type="button"
          onClick={onClick}
        >
          <Plus size={16} />
          {action}
        </AppButton>
      )}
    </article>
  );
}
