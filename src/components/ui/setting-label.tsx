import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function SettingLabel({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="setting-label">
      <span className={`stat-icon settings-feature-icon ${tone}`}>
        <Icon aria-hidden size={24} />
      </span>
      <div>
        <strong>{title}</strong>
        {children}
      </div>
    </div>
  );
}
