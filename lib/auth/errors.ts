export function translateAuthError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("invalid login credentials")) {
    return "Email atau password salah. Periksa kembali lalu coba lagi.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email belum diverifikasi. Silakan cek inbox atau folder spam email Anda.";
  }
  if (lower.includes("user already registered") || lower.includes("already exists")) {
    return "Email ini sudah terdaftar. Silakan masuk melalui halaman Login.";
  }
  if (lower.includes("database error saving new user")) {
    return "Gagal membuat profil akun di database. Pastikan migration 00003_fix_auth_trigger.sql dan 00005_fix_grants_and_auth.sql sudah dijalankan di Supabase.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Terlalu banyak percobaan. Tunggu beberapa saat sebelum mencoba lagi.";
  }
  if (lower.includes("password should be at least")) {
    return "Password terlalu pendek. Gunakan minimal 8 karakter dengan huruf dan angka.";
  }
  if (lower.includes("invalid email")) {
    return "Format alamat email tidak valid.";
  }

  return message;
}

export function getSafeRedirectPath(raw: string | null | undefined): string {
  if (!raw) return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}
