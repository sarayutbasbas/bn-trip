import { z } from "zod";
export const insuranceSchema = z
  .object({
    userId: z.string().uuid(),
    noInsurance: z.boolean().default(false),
    policies: z
      .array(
        z.object({
          localId: z.string().uuid().optional(),
          id: z.string().uuid().optional(),
          insuredName: z.string().trim().min(2, "กรุณากรอกชื่อผู้เอาประกัน").max(180),
          providerName: z.string().trim().min(2, "กรุณากรอกบริษัทประกัน").max(160),
          policyNumber: z
            .string()
            .trim()
            .min(2, "กรุณากรอกเลขที่กรมธรรม์")
            .max(120),
          documentId: z.string().uuid().nullable().default(null),
        }),
      )
      .max(10),
  })
  .superRefine((value, context) => {
    if (!value.noInsurance && !value.policies.length)
      context.addIssue({
        code: "custom",
        message: "กรุณาเพิ่มประกันอย่างน้อย 1 ฉบับ",
        path: ["policies"],
      });
  });
