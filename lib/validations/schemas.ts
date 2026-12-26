import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(6, "Password minimal 6 karakter"),
});

export const registerSchema = z
  .object({
    fullName: z.string().min(2, "Nama lengkap minimal 2 karakter").max(100),
    email: z.string().email("Format email tidak valid"),
    password: z
      .string()
      .min(8, "Password minimal 8 karakter")
      .regex(/[A-Za-z]/, "Password harus mengandung huruf")
      .regex(/[0-9]/, "Password harus mengandung angka"),
    confirmPassword: z.string().min(1, "Konfirmasi password wajib diisi"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().email("Format email tidak valid"),
});

export const createPaymentSchema = z.object({
  amount: z
    .number()
    .int("Nominal harus berupa bilangan bulat IDR")
    .min(1000, "Nominal minimum Rp1.000")
    .max(50000000, "Nominal maksimum Rp50.000.000"),
  customer_name: z.string().min(1).max(120).optional(),
  customer_email: z.string().email().optional().or(z.literal("")),
  customer_phone: z.string().min(6).max(20).optional().or(z.literal("")),
  description: z.string().max(255).optional(),
  payment_method: z.enum(["QRIS", "PAYMENT_LINK"]).default("QRIS"),
  external_id: z.string().max(100).optional(),
  idempotency_key: z.string().max(120).optional(),
  expires_in_seconds: z.number().int().min(300).max(86400).default(1800),
  metadata: z.record(z.unknown()).optional(),
});

export const uploadedQrisSchema = z.object({
  display_name: z.string().min(2, "Nama merchant QRIS minimal 2 karakter").max(80),
  store_name: z.string().min(2, "Nama toko/bisnis minimal 2 karakter").max(80),
  qris_type: z.enum(["uploaded_static", "provider_dynamic"]).default("uploaded_static"),
  notes: z.string().max(300).optional(),
  is_active: z.boolean().default(true),
  is_primary: z.boolean().default(false),
});

export const createWithdrawalSchema = z.object({
  amount: z
    .number()
    .int("Nominal harus bilangan bulat IDR")
    .min(10000, "Nominal minimum pencairan Rp10.000")
    .max(100000000, "Nominal maksimum pencairan Rp100.000.000"),
  method_type: z.enum(["bank_transfer", "ewallet"]),
  channel_code: z.string().min(2, "Pilih bank atau e-wallet").max(20),
  channel_name: z.string().min(2).max(60),
  account_number: z
    .string()
    .regex(/^\d{6,24}$/, "Nomor rekening / e-wallet harus 6-24 digit angka"),
  account_holder_name: z.string().min(2, "Nama pemilik rekening wajib diisi").max(120),
  payout_timing: z.enum(["realtime", "scheduled"]).default("realtime"),
  scheduled_for: z.string().datetime().optional().nullable(),
  pin: z.string().regex(/^\d{6}$/, "PIN keamanan harus 6 digit angka"),
  idempotency_key: z.string().max(120).optional(),
});

export const setPinSchema = z
  .object({
    currentPassword: z.string().min(6, "Masukkan password akun saat ini untuk verifikasi"),
    currentPin: z.string().regex(/^\d{6}$/).optional().or(z.literal("")),
    newPin: z.string().regex(/^\d{6}$/, "PIN baru harus 6 digit angka"),
    confirmPin: z.string().regex(/^\d{6}$/, "Konfirmasi PIN harus 6 digit angka"),
  })
  .refine((data) => data.newPin === data.confirmPin, {
    message: "Konfirmasi PIN tidak cocok",
    path: ["confirmPin"],
  });

export const webhookEndpointSchema = z.object({
  url: z
    .string()
    .url("URL webhook harus valid (https://...)")
    .refine(
      (u) => u.startsWith("https://") || u.startsWith("http://localhost"),
      "URL webhook wajib menggunakan HTTPS di luar localhost"
    ),
  description: z.string().max(200).optional(),
  events: z.array(z.string()).min(1, "Pilih minimal 1 event webhook"),
  is_active: z.boolean().default(true),
});

export const merchantSettingsSchema = z.object({
  business_name: z.string().min(2).max(120),
  business_category: z.string().max(80).optional(),
  business_description: z.string().max(500).optional(),
  business_email: z.string().email().optional().or(z.literal("")),
  business_phone: z.string().max(25).optional(),
  business_address: z.string().max(300).optional(),
  website_url: z.string().url().optional().or(z.literal("")),
  settlement_schedule: z.enum([
    "realtime",
    "hourly_1",
    "hourly_6",
    "hourly_12",
    "daily",
    "custom",
  ]),
  settlement_custom_hour: z.number().int().min(0).max(23).optional().nullable(),
  auto_settlement_enabled: z.boolean().default(true),
});

export const supportTicketSchema = z.object({
  subject: z.string().min(4, "Subjek minimal 4 karakter").max(120),
  category: z.enum(["general", "payment", "qris", "settlement", "withdrawal", "api", "security"]),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  message: z.string().min(10, "Pesan minimal 10 karakter").max(2000),
});
