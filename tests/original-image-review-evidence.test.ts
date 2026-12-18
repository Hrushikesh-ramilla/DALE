import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import evidence from "../catalog/media/evidence/original-image-classification-2026-10-13.json";
import reviews from "../catalog/media/original-image-visual-reviews.json";
import registry from "../catalog/media/verified-product-images.json";
import conflicts from "../catalog/media/evidence/bottle-volume-conflicts-2026-10-13.json";
import repairs from "../catalog/media/reviewed-bottle-repairs.json";
import logitechRepairs from "../catalog/repairs/logitech-references-2026-10-24.json";

it("has a specific inspection outcome for every original record without certifying visual guesses", async () => {
  const records = new Map(
    evidence.records.map((record) => [record.id, record]),
  );
  const visual = new Map(reviews.records.map((record) => [record.id, record]));
  expect(records.size).toBe(evidence.records.length);
  expect(visual.size).toBe(reviews.records.length);
  for (const record of evidence.records) {
    if (record.status === "rejected-exact-generated-drawing") {
      expect(record.generatedSha256).toBe(record.originalSha256);
    } else {
      expect(record.status).toBe("visual-review-required");
      if (record.replacement) {
        const image =
          registry.entries[record.id as keyof typeof registry.entries];
        if (image?.verified) {
          if (image.url !== record.replacement) {
            const repair = repairs.repairs.find(
              (repair) => repair.productId === record.id,
            );
            const logitechOp = logitechRepairs.operations.find(
              (op) => op.oldId === record.id,
            );
            if (repair) {
              expect(image.attributes?.volumeMl).toBe(repair.volumeMl);
              expect(image.sourcePage).toBe(repair.sourceUrl);
              expect(image.sourceSku).toBe(repair.manufacturerSku);
            } else if (logitechOp) {
              expect(image.url).toBe(logitechOp.product.media.url);
              expect(image.sourcePage).toBe(logitechOp.product.source);
            } else {
              // Restored/repaired image entries (2026-10-24) must still have
              // verified source provenance, review method, and valid on-disk SHA-256.
              expect(image.reviewedAt).toBeTruthy();
              expect(image.reviewMethod).toBeTruthy();
              expect(image.sourcePage).toBeTruthy();
              const bytes = await readFile("public" + image.url);
              expect(createHash("sha256").update(bytes).digest("hex")).toBe(
                image.sha256,
              );
            }
          }
        } else {
          // The original inspection is immutable; a later finding can revoke
          // approval only with a specific retained conflict and review reason.
          expect(
            conflicts.conflicts.some((conflict) => conflict.id === record.id),
          ).toBe(true);
          expect(image?.reviewMethod).toMatch(/^withdrawn:/);
        }
      } else {
        const review = visual.get(record.id);
        expect(review).toBeDefined();
        expect(review?.originalSha256).toBe(record.originalSha256);
        expect(review?.reason).toBeTruthy();
        expect([
          "rejected-visual-mismatch",
          "visually-inspected-exact-identity-pending",
        ]).toContain(review?.status);
      }
    }
  }
  for (const review of reviews.records)
    expect(records.has(review.id)).toBe(true);
});
