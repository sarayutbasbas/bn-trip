"use client";

import { AppButton } from "./ui/buttons";
import { Heart } from "lucide-react";

export function TripFavoriteButton({
  favorite,
  onToggle,
  disabled = false,
  placement = "card",
  label = favorite ? "นำออกจากทริปที่ติดดาว" : "ติดดาวทริปนี้",
}: {
  placement?: "card" | "cover" | "hotel";
  label?: string;
  favorite: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const style =
    placement === "cover"
      ? "trip-cover-favorite"
      : placement === "hotel"
        ? "accommodation-favorite-button"
        : "trip-favorite-button";
  return (
    <AppButton
      variant={placement === "cover" ? "media" : "favorite"}
      onlineOnly
      type="button"
      className={`${style}${favorite ? (placement === "hotel" ? " active" : " is-favorite") : ""}`}
      aria-label={label}
      aria-pressed={favorite}
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Heart
        size={16}
        fill={favorite ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </AppButton>
  );
}
