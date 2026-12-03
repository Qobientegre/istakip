import { DEFAULT_SETTINGS, settingByKey, type SettingsMap } from "@istakip/shared";
import type { Db } from "../db/client.js";
import { settings } from "../db/schema.js";

export async function getSettings(db: Db): Promise<SettingsMap> {
  const rows = await db.select().from(settings);
  const result: SettingsMap = { ...DEFAULT_SETTINGS };
  for (const row of rows) if (settingByKey.has(row.key)) result[row.key] = row.value as SettingsMap[string];
  return result;
}

/** Bir kural değerini tanımına göre doğrular; geçersizse hata mesajı döner. */
export function validateSetting(key: string, value: unknown, roleKeys: string[]): string | null {
  const def = settingByKey.get(key);
  if (!def) return "Bilinmeyen kural.";
  if (def.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) return "Sayı olmalı.";
    if (def.min !== undefined && value < def.min) return `En az ${def.min} olmalı.`;
    if (def.max !== undefined && value > def.max) return `En fazla ${def.max} olmalı.`;
  } else if (def.type === "boolean") {
    if (typeof value !== "boolean") return "Evet/Hayır olmalı.";
  } else if (def.type === "roles") {
    if (!Array.isArray(value) || !value.every(v => typeof v === "string" && roleKeys.includes(v))) return "Geçersiz rol listesi.";
    if (value.includes("admin")) return "Admin rolü Yöneticiye verilemez.";
  }
  return null;
}
