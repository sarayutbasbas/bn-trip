"use client";
import type { ComponentProps } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { OnlineButton } from "../online-controls";

type Props = ComponentProps<"button"> & {
  onlineOnly?: boolean;
  allowOffline?: boolean;
};
const variants = {
  primary: "primary-btn",
  secondary: "secondary-btn",
  toolbar: "icon-btn",
  section: "trip-section-add",
  remove: "delete-record-btn",
  confirm: "confirm-delete",
  cancel: "confirm-cancel",
  clear: "",
  close: "icon-btn",
  back: "icon-btn",
  media: "",
  quiet: "smart-action",
  setting: "settings-clear-offline-btn",
  compact: "",
  favorite: "",
  filter: "trip-directory-filter-toggle",
};
type Variant = keyof typeof variants;
function classes(variant: Variant, extra = "") {
  return ["ui-button", "ui-" + variant, variants[variant], extra]
    .filter(Boolean)
    .join(" ");
}
export function AppButton({
  variant,
  onlineOnly,
  allowOffline,
  className,
  type = "button",
  ...props
}: Props & { variant: Variant }) {
  const common = { ...props, type, className: classes(variant, className) };
  return onlineOnly ? (
    <OnlineButton {...common} allowOffline={allowOffline} />
  ) : (
    <button {...common} />
  );
}
type IconProps = Omit<Props, "children"> & { "aria-label": string };
export function CloseButton(props: IconProps) {
  return (
    <AppButton {...props} variant="close">
      <X size={21} aria-hidden />
    </AppButton>
  );
}
export function ClearButton(props: IconProps) {
  return (
    <AppButton {...props} variant="clear">
      <X size={15} aria-hidden />
    </AppButton>
  );
}
export function BackButton(
  props:
    | (IconProps & { href?: never })
    | (ComponentProps<typeof Link> & { href: string; "aria-label": string }),
) {
  const icon = <ChevronLeft size={24} aria-hidden />;
  if (props.href !== undefined)
    return (
      <Link {...props} className={classes("back", props.className)}>
        {icon}
      </Link>
    );
  return (
    <AppButton {...props} variant="back">
      {icon}
    </AppButton>
  );
}
export function AddButton({ children, ...props }: Props) {
  return (
    <AppButton {...props} variant="section">
      <Plus size={21} aria-hidden />
      {children}
    </AppButton>
  );
}
export function DeleteButton({ children, ...props }: Props) {
  return (
    <AppButton {...props} variant="remove">
      {children ?? <Trash2 size={19} aria-hidden />}
    </AppButton>
  );
}

export function ToolbarLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className={classes("toolbar", props.className)} />;
}

export function CompactDeleteButton(props: IconProps) {
  return (
    <AppButton {...props} variant="compact">
      <Trash2 size={16} aria-hidden />
    </AppButton>
  );
}
export function EditButton(props: IconProps) {
  return (
    <AppButton {...props} variant="compact">
      <Pencil size={16} aria-hidden />
    </AppButton>
  );
}
export function MoreButton(props: IconProps) {
  return (
    <AppButton {...props} variant="compact" className="checklist-more">
      <MoreHorizontal size={18} aria-hidden />
    </AppButton>
  );
}
