import { useEffect, useState } from "react";

export type Locale = "zh" | "en";
export type Localized = { zh: string; en: string };

/**
 * 语种解析优先级：
 * 1. `<html lang>`（非空时优先生效，确保 Lab 嵌入态切换语言能稳定覆盖系统语言）；
 * 2. `navigator.language`（仅在 `<html lang>` 缺失或为空白时作为回退）；
 * 3. 默认 `"zh"`。
 */
export function readLocale(): Locale {
  if (typeof document === "undefined") return "zh";
  const docLang = document.documentElement.lang.trim();
  if (docLang) return docLang.toLowerCase().startsWith("en") ? "en" : "zh";
  if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("en")) {
    return "en";
  }
  return "zh";
}

export function useLocale(): Locale {
  const [locale, setLocale] = useState<Locale>(readLocale);

  useEffect(() => {
    const sync = () => setLocale(readLocale());
    window.addEventListener("lightui:prefs", sync);
    window.addEventListener("languagechange", sync);
    const observer =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(sync)
        : null;
    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });
    return () => {
      window.removeEventListener("lightui:prefs", sync);
      window.removeEventListener("languagechange", sync);
      observer?.disconnect();
    };
  }, []);

  return locale;
}

export function loc(zh: string, en: string): Localized {
  return { zh, en };
}

export function pick(text: Localized, locale: Locale): string {
  return text[locale];
}
