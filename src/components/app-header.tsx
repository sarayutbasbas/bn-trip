import Image from "next/image";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { AppButton } from "./ui/buttons";
export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="RouteRao · หน้าแรก">
      <Image className="route-mark"
        src="/routerao-logo-transparent-512.png"
        alt="RouteRao"
        width={48}
        height={48}
        priority
        unoptimized
      />
      <div>
        RouteRao<small>travel smarter together</small>
      </div>
    </Link>
  );
}

export function RefreshButton({
  busy,
  onClick,
  label = "รีเฟรช",
}: {
  busy: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <AppButton
      onlineOnly
      variant="toolbar"
      className="home-refresh-btn"
      onClick={onClick}
      disabled={busy}
      aria-label={label}
      title={label}
    >
      <RefreshCw
        aria-hidden
        className={busy ? "analytics-refresh-spinning" : ""}
        size={24}
      />
    </AppButton>
  );
}
