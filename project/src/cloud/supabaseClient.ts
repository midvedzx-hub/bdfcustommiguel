import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** ไม่ได้ตั้งค่า VITE_SUPABASE_* = ปิดระบบคลาวด์ทั้งหมด (เกมยังใช้ข้อมูลในเครื่องได้ตามปกติ) */
export const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;
export const cloudConfigured = !!supabase;
