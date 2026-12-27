"use client";

import { useRouter } from "next/navigation";
import { AttachmentPreviewOverlay } from "./attachment-preview-overlay";

export function DocumentViewerPage({
  tripId,
  documentId,
  title,
  filename,
  mimeType,
}: {
  tripId: string;
  documentId: string;
  title: string;
  filename: string;
  mimeType: string;
}) {
  const router = useRouter();
  return (
    <AttachmentPreviewOverlay
      preview={{
        title,
        filename,
        mimeType,
        url: `/api/trips/${tripId}/documents/${documentId}/file`,
      }}
      onClose={() => {
        if (history.state?.appEntry) router.back();
        else router.replace(`/trips/${tripId}?workspace=documents`);
      }}
    />
  );
}
