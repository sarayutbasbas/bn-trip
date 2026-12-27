import { useOnline } from "@/src/components/online-controls";
import type { ComponentProps } from "react";
import { router } from "./navigation";
export default function Link({
  href = "",
  onClick,
  replace,
  scroll,
  prefetch,
  ...rest
}: ComponentProps<"a"> & {
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean;
}) {
  void prefetch;
  const disabled =
    !useOnline() && (href === "/settings/system" || /^https?:/.test(href));
  return (
    <a
      {...rest}
      aria-disabled={disabled || undefined}
      data-offline-disabled={disabled || undefined}
      href={disabled ? undefined : href}
      onClick={(e) => {
        if (disabled) return e.preventDefault();
        onClick?.(e);
        if (
          e.defaultPrevented ||
          e.button ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          rest.target ||
          rest.download ||
          !href.startsWith("/") ||
          href.startsWith("/api/")
        )
          return;
        e.preventDefault();
        (replace ? router.replace : router.push)(href, { scroll });
      }}
    />
  );
}
