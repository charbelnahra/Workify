import { z } from "zod";

export const attachmentSchema = z.object({
  fileName: z.string().trim().min(1).max(255),

  mimeType: z.enum([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "text/plain",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ]),

  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
});