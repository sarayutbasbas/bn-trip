import { Search } from "lucide-react";
import { OnlineInput } from "../online-controls";
import { ClearButton } from "./buttons";
type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label?: string;
  clearLabel?: string;
  className?: string;
};
export function SearchField({
  value,
  onChange,
  placeholder,
  label = placeholder,
  clearLabel = "ล้างการค้นหา",
  className = "",
}: Props) {
  return (
    <div role="search" className={`ui-search ${className}`}>
      <Search size={19} aria-hidden />
      <OnlineInput
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
      {value && (
        <ClearButton onClick={() => onChange("")} aria-label={clearLabel} />
      )}
    </div>
  );
}
