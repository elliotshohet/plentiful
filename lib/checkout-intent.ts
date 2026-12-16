import { z } from "zod";
export const submissionSchema = z.object({
  customerId: z.string().min(1).max(100),
  billId: z.string().min(1).max(100),
  requestKey: z.string().min(1).max(100),
  cardId: z.enum(["everyday", "weekend"]),
  rewards: z.number().int().nonnegative().safe(),
  simulateFailure: z.boolean(),
  scenario: z
    .enum(["approved", "declined", "delayed", "lost-response"])
    .optional(),
});
export type Submission = z.infer<typeof submissionSchema>;
export const intentSchema = z.object({
  version: z.literal(1),
  customerId: z.string(),
  merchantId: z.string(),
  index: z.number().int().min(0).max(1),
  quantity: z.number().int().min(1).max(5),
  credit: z.string().regex(/^\d+(\.\d{1,2})?$/),
  cardId: z.enum(["everyday", "weekend"]),
  outcome: z.enum(["approved", "declined", "delayed", "lost-response"]),
  billId: z.string(),
  draftKey: z.string(),
  total: z.number().int().positive(),
  submission: submissionSchema.nullable(),
  lossDelivered: z.boolean().default(false),
});
export type CheckoutIntent = z.infer<typeof intentSchema>;
export function loadIntent(): CheckoutIntent | null {
  try {
    const value = JSON.parse(
      sessionStorage.getItem("plentiful-pending") ?? "null",
    );
    const parsed = intentSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
export const receiptSchema = z.object({
  id: z.string(),
  billId: z.string(),
  merchantId: z.string(),
  merchant: z.string(),
  date: z.string().datetime(),
  item: z.string(),
  quantity: z.number().int().positive(),
  total: z.number().int().positive(),
  card: z.number().int().nonnegative(),
  rewards: z.number().int().nonnegative(),
  earned: z.number().int().nonnegative(),
  cardLabel: z.string(),
  currency: z.literal("USD").optional(),
});
