export const LOCALE_CODES = ["zh", "en", "ja", "ar"] as const;

export type LocaleCode = (typeof LOCALE_CODES)[number];

export type TextDirection = "ltr" | "rtl";

export type LocaleMenuItemId =
  | "docs"
  | "feedback"
  | "follow"
  | "theme"
  | "density"
  | "language";

export type LocaleMenuItem = {
  readonly id: LocaleMenuItemId;
  readonly label: string;
  readonly hint?: string;
};

export type LocaleSceneMeta = {
  readonly seed: number;
  readonly productTag: string;
};

export type LocaleDefinition = {
  readonly code: LocaleCode;
  readonly nativeLabel: string;
  readonly dir: TextDirection;
  readonly headerTitle: string;
  readonly ariaAnnouncement: string;
  readonly menuItems: readonly LocaleMenuItem[];
  readonly scene: LocaleSceneMeta;
};

export const LOCALES: Readonly<Record<LocaleCode, LocaleDefinition>> = {
  zh: {
    code: "zh",
    nativeLabel: "中文",
    dir: "ltr",
    headerTitle: "工作区菜单",
    ariaAnnouncement: "界面语言已切换为中文",
    menuItems: [
      { id: "docs", label: "文档与指南" },
      { id: "feedback", label: "意见反馈" },
      { id: "follow", label: "更新动态" },
      { id: "theme", label: "外观主题", hint: "跟随系统" },
      { id: "density", label: "列表密度", hint: "标准" },
      { id: "language", label: "语言", hint: "中文" },
    ],
    scene: {
      seed: 202601,
      productTag: "ZH · LTR · UTC+8",
    },
  },
  en: {
    code: "en",
    nativeLabel: "English",
    dir: "ltr",
    headerTitle: "Workspace",
    ariaAnnouncement: "Interface language switched to English",
    menuItems: [
      { id: "docs", label: "Docs & Guides" },
      { id: "feedback", label: "Feedback" },
      { id: "follow", label: "Changelog" },
      { id: "theme", label: "Appearance", hint: "System" },
      { id: "density", label: "Density", hint: "Standard" },
      { id: "language", label: "Language", hint: "English" },
    ],
    scene: {
      seed: 202602,
      productTag: "EN · LTR · UTC-5",
    },
  },
  ja: {
    code: "ja",
    nativeLabel: "日本語",
    dir: "ltr",
    headerTitle: "ワークスペース",
    ariaAnnouncement: "表示言語を日本語に切り替えました",
    menuItems: [
      { id: "docs", label: "ドキュメント" },
      { id: "feedback", label: "フィードバック" },
      { id: "follow", label: "更新履歴" },
      { id: "theme", label: "外観テーマ", hint: "自動" },
      { id: "density", label: "表示密度", hint: "標準" },
      { id: "language", label: "言語", hint: "日本語" },
    ],
    scene: {
      seed: 202603,
      productTag: "JA · LTR · UTC+9",
    },
  },
  ar: {
    code: "ar",
    nativeLabel: "العربية",
    dir: "rtl",
    headerTitle: "مساحة العمل",
    ariaAnnouncement: "تم تبديل لغة الواجهة إلى العربية",
    menuItems: [
      { id: "docs", label: "الوثائق والأدلة" },
      { id: "feedback", label: "الملاحظات" },
      { id: "follow", label: "سجل التحديثات" },
      { id: "theme", label: "المظهر", hint: "النظام" },
      { id: "density", label: "الكثافة", hint: "قياسي" },
      { id: "language", label: "اللغة", hint: "العربية" },
    ],
    scene: {
      seed: 202604,
      productTag: "AR · RTL · UTC+4",
    },
  },
};

export function isLocaleCode(value: string): value is LocaleCode {
  return (LOCALE_CODES as readonly string[]).includes(value);
}

export function getLocale(code: LocaleCode): LocaleDefinition {
  return LOCALES[code];
}
