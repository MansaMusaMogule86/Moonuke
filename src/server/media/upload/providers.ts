import "server-only";
import { env } from "@/server/env";
import { DiskStorage, HouseReviewScanner } from "./disk";

/** The configured production providers, or null when uploads are off. */
export function mediaProviders(): { storage: DiskStorage; scanner: HouseReviewScanner } | null {
  const e = env();
  if (e.FEATURE_UPLOADS !== "on" || e.STORAGE_PROVIDER !== "disk" || e.SCAN_PROVIDER !== "house_review") return null;
  return { storage: new DiskStorage(e.MEDIA_DIR), scanner: new HouseReviewScanner() };
}
