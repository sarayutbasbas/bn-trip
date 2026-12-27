import { Settings2, type LucideIcon } from "lucide-react";
import { OnlineButton } from "./online-controls";
import { AddButton, AppButton } from "./ui/buttons";
import { SearchField } from "./ui/search-field";
import type { ReactNode } from "react";
const identity = (s: string) => s;
type ControlsProps = {
  query: string;
  onQuery: (value: string) => void;
  expanded: boolean;
  active: boolean;
  openFilters: () => void;
  addLabel: string;
  onAdd: () => void;
  sort?: ReactNode;
  t?: (s: string) => string;
};
export function TripDirectoryControls({
  query,
  onQuery,
  expanded,
  active,
  openFilters,
  addLabel,
  onAdd,
  sort,
  t = identity,
}: ControlsProps) {
  return (
    <div
      className={sort ? "trip-directory-search-row" : "trip-ideas-search-row"}
    >
      <SearchField
        className={`trip-search trip-ideas-search${sort ? " trip-directory-search" : ""}`}
        value={query}
        onChange={onQuery}
        placeholder={t("ค้นหาทริป เมือง หรือประเทศ")}
        clearLabel={t("ล้างการค้นหา")}
      />
      <AppButton
        onlineOnly
        variant="filter"
        className={expanded || active ? "active" : ""}
        onClick={openFilters}
        aria-expanded={expanded}
        aria-label={t("ตั้งค่าตัวกรอง")}
        title={t("ตั้งค่าตัวกรอง")}
      >
        <Settings2 size={21} />
        {active && (
          <i
            className="notification-dot trip-directory-filter-dot"
            aria-label={t("กำลังใช้ตัวกรอง")}
          />
        )}
      </AppButton>
      {sort}
      <AddButton
        className={sort ? "trip-directory-add-button" : "trip-ideas-add-button"}
        onClick={onAdd}
        aria-label={addLabel}
        title={addLabel}
      />
    </div>
  );
}
export function TripTypeFilter<T extends string>({
  options,
  value,
  onChange,
  t = identity,
}: {
  options: Array<{ value: T; label: string; Icon: LucideIcon }>;
  value: T;
  onChange: (next: T) => void;
  t?: (s: string) => string;
}) {
  return (
    <section className="trip-directory-filter-section">
      <h3>{t("ประเภททริป")}</h3>
      <div
        className="trip-type-options status-filter trip-directory-type-options trip-idea-trip-type-options"
        role="group"
        aria-label={t("ประเภททริป")}
      >
        {options.map(({ value: key, label, Icon }) => (
          <OnlineButton
            type="button"
            key={key}
            className={`${value === key ? "active" : ""} status-${key}`}
            onClick={() => onChange(key)}
            aria-pressed={value === key}
          >
            <Icon size={24} />
            <span>
              <strong>{t(label)}</strong>
            </span>
          </OnlineButton>
        ))}
      </div>
    </section>
  );
}
