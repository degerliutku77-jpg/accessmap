"use client";
import { useEffect } from "react";
import { startTranslation } from "@/lib/i18n";

/** Sunucu sürümünde (Next.js) arayüz çevirisini hidrasyondan sonra başlatır. */
export function I18nBoot() {
  useEffect(() => startTranslation(), []);
  return null;
}
