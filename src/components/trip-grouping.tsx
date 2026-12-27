import { CalendarRange, Globe2, Layers } from "lucide-react";
import { OnlineButton } from "./online-controls";

const choices = [
  ["kind", "ประเภท", Layers],
  ["country", "ประเทศ", Globe2],
  ["time", "ช่วงเวลา", CalendarRange],
] as const;
export type GroupMode = (typeof choices)[number][0];

export function TripGrouping({ value, onChange }: {
  value: GroupMode;
  onChange: (mode: GroupMode) => void;
}) {
  return (
    <div className="trip-grouping" role="group" aria-label="จัดกลุ่ม">
      {choices.map(([mode, title, Icon]) => (
        <OnlineButton key={mode} type="button" aria-pressed={mode === value}
          onClick={() => onChange(mode)}>
          <span><Icon aria-hidden size={15} />{title}</span>
        </OnlineButton>
      ))}
    </div>
  );
}
