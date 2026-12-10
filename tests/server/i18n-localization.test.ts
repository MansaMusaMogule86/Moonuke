import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  type MessageKey,
  SUPPORTED_LOCALES,
  findMissingTranslationKeys,
  formatLocalizedDate,
  formatPlural,
  getAllMessageKeys,
  getWorkspaceCopy,
  localeDirection,
  normalizeLocale,
  t,
  translateServerError,
} from "@/lib/i18n";

describe("DivaFans i18n & Arabic RTL Localization", () => {
  it("reports zero missing or empty translation keys across EN, FR, and AR", () => {
    const missing = findMissingTranslationKeys();
    expect(missing).toEqual({ en: [], fr: [], ar: [] });
    expect(getAllMessageKeys("en").length).toBeGreaterThan(80);
    expect(getAllMessageKeys("ar").length).toBe(getAllMessageKeys("en").length);
    expect(getAllMessageKeys("fr").length).toBe(getAllMessageKeys("en").length);
  });

  it("maps locales to the correct document direction", () => {
    expect(localeDirection("ar")).toBe("rtl");
    expect(localeDirection("en")).toBe("ltr");
    expect(localeDirection("fr")).toBe("ltr");
    expect(normalizeLocale("AR-sa")).toBe("ar");
    expect(normalizeLocale("fr-FR")).toBe("fr");
    expect(normalizeLocale("unknown")).toBe("en");
    expect(SUPPORTED_LOCALES).toEqual(["en", "fr", "ar"]);
  });

  it("delivers all required Phase 2 Arabic translations for Fan Home and navigation", () => {
    const ar = getWorkspaceCopy("ar");
    expect(t("ar", "home.eyebrow")).toBe("آخر المنشورات");
    expect(t("ar", "home.title")).toBe("منشورات المبدعات اللاتي تتابعهن وتشترك معهن");
    expect(t("ar", "home.subtitle")).toBe("أحدث منشورات المبدعات اللاتي تتابعهن أو تشترك معهن");
    expect(t("ar", "home.myAccess")).toBe("اشتراكاتي وصلاحيات الوصول");
    expect(t("ar", "home.exploreCreators")).toBe("استكشف المبدعات");
    expect(t("ar", "home.welcomeEyebrow")).toBe("مرحباً بك في DivaFans");
    expect(t("ar", "home.welcomeTitle")).toBe("تابع المبدعات أو اشترك معهن لإنشاء صفحتك الرئيسية");
    expect(t("ar", "home.availableCreators")).toBe("مبدعات يمكنك اكتشافهن");
    expect(t("ar", "home.seeAllExplore")).toBe("عرض جميع المبدعات");
    expect(ar.signOut).toBe("تسجيل الخروج");
    expect(ar.notifications).toBe("الإشعارات");
    expect(ar.fanNav.messages).toBe("الرسائل");
    expect(ar.fanNav.account).toBe("الحساب");
    expect(ar.fanNav.home).toBe("الرئيسية");
    expect(ar.fanNav.explore).toBe("استكشاف");
    expect(ar.studioNav.tiers).toBe("الاشتراكات");
    expect(ar.switchToCreatorStudio).toBe("الانتقال إلى استوديو المبدعة");
  });

  it("interpolates template parameters cleanly without losing brand names or prices", () => {
    expect(t("ar", "home.unlockFor", { price: "$12" })).toBe("افتح المحتوى مقابل $12");
    expect(t("en", "home.unlockFor", { price: "$12" })).toBe("Unlock for $12");
    expect(t("fr", "home.unlockFor", { price: "$12" })).toBe("Débloquer pour $12");
  });

  it("handles Arabic plural rules (0, 1, 2, 3-10, 11+)", () => {
    expect(formatPlural("ar", 0, "photos")).toBe("0 صور");
    expect(formatPlural("ar", 1, "photos")).toBe("صورة واحدة");
    expect(formatPlural("ar", 2, "photos")).toBe("صورتان");
    expect(formatPlural("ar", 5, "photos")).toBe("5 صور");
    expect(formatPlural("ar", 15, "photos")).toBe("15 صورة");
    expect(formatPlural("en", 1, "photos")).toBe("1 photo");
    expect(formatPlural("en", 4, "photos")).toBe("4 photos");
  });

  it("translates server errors, and leaves unknown ones unchanged", () => {
    expect(translateServerError("fr", "Choose a reason.")).toBe("Choisissez un motif.");
    expect(translateServerError("fr", "Something new.")).toBe("Something new.");
    // The English text is the lookup key, so it must still match what the server sends.
    const source = ["services/engagement", "services/safety", "services/rateLimit", "messaging/risk", "actions/club", "actions/safety", "validation"]
      .map((p) => readFileSync(`src/server/${p}.ts`, "utf8"))
      .join("");
    for (const key of getAllMessageKeys("en").filter((k) => k.startsWith("serverError."))) {
      expect(source, key).toContain(`"${t("en", key as MessageKey)}"`);
    }
  });

  it("formats dates according to active locale", () => {
    const iso = "2026-11-28T12:00:00.000Z";
    const enDate = formatLocalizedDate(iso, "en");
    const frDate = formatLocalizedDate(iso, "fr");
    const arDate = formatLocalizedDate(iso, "ar");
    expect(enDate).toBeTruthy();
    expect(frDate).toBeTruthy();
    expect(arDate).toBeTruthy();
    expect(arDate).not.toBe(enDate);
  });
});
