import { describe, expect, it } from "vitest";
import { translate } from "./i18n";

describe("UI translations", () => {
  it.each(["ru", "en", "uk", "de"] as const)(
    "provides independent interface labels for %s",
    (language) => {
      const strings = translate(language);
      expect(strings.reviewTitle.length).toBeGreaterThan(0);
      expect(strings.upload.length).toBeGreaterThan(0);
      expect(strings.invalidUpload.length).toBeGreaterThan(0);
      expect(strings.exportPdf.length).toBeGreaterThan(0);
      expect(strings.errorUploadType.length).toBeGreaterThan(0);
      expect(strings.result.inconclusive.length).toBeGreaterThan(0);
    },
  );
});
