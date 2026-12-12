export const DOCUMENT_QUOTA_BYTES = Number.MAX_SAFE_INTEGER;
export const DOCUMENT_QUOTA_MESSAGE = "อัปโหลดเอกสารไม่สำเร็จ";
export const PDF_LIMIT_BYTES = Number.MAX_SAFE_INTEGER;
export const IMAGE_LIMIT_BYTES = Number.MAX_SAFE_INTEGER;
export const DOCUMENT_TYPES = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

export function validateDocument(mimeType: string, size: number) {
  if (!(mimeType in DOCUMENT_TYPES)) return "รองรับ PDF, JPG, PNG และ WebP";
  if (!Number.isFinite(size) || size <= 0) return "ไฟล์ไม่ถูกต้อง";
  return null;
}

export function documentExtension(mimeType: string) {
  return DOCUMENT_TYPES[mimeType as keyof typeof DOCUMENT_TYPES];
}
