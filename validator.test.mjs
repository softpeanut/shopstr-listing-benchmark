import assert from "node:assert/strict";
import test from "node:test";
import { validateListing } from "./validator.mjs";

const valid = {
  kind: 30402,
  content: "A digital product.",
  tags: [
    ["d", "product"],
    ["title", "Product"],
    ["summary", "Summary"],
    ["published_at", "1787893200"],
    ["price", "100", "SAT"],
    ["type", "simple", "digital"],
    ["visibility", "on-sale"],
    ["stock", "1"],
    ["image", "https://example.com/card.png", "1200x630"],
    ["t", "digital"],
  ],
};

test("accepts a complete digital listing", () => {
  const report = validateListing(valid);
  assert.equal(report.counts.errors, 0);
  assert.equal(report.counts.warnings, 0);
});

test("finds missing required extension tags", () => {
  const report = validateListing({ kind: 30402, content: "", tags: [] });
  assert.equal(report.counts.errors, 3);
  assert.ok(report.issues.some((item) => item.code === "tag.price.missing"));
});

test("validates price, stock, and image shapes", () => {
  const input = structuredClone(valid);
  input.tags = input.tags.map((tag) => tag[0] === "price" ? ["price", "-1", "US dollars"] : tag);
  input.tags = input.tags.map((tag) => tag[0] === "stock" ? ["stock", "1.5"] : tag);
  input.tags = input.tags.map((tag) => tag[0] === "image" ? ["image", "file:///private.png", "square"] : tag);
  const codes = validateListing(input).issues.map((item) => item.code);
  assert.ok(codes.includes("tag.price.amount"));
  assert.ok(codes.includes("tag.price.code"));
  assert.ok(codes.includes("tag.stock"));
  assert.ok(codes.includes("tag.image.url"));
  assert.ok(codes.includes("tag.image.dimensions"));
});

test("warns before publishing personal contact and digital location", () => {
  const input = structuredClone(valid);
  input.content = "Contact maker@example.com or +1 (555) 123-4567";
  input.tags.push(["location", "Home"]);
  input.tags.push(["g", "u4pruy"]);
  const codes = validateListing(input).issues.map((item) => item.code);
  assert.ok(codes.includes("privacy.email"));
  assert.ok(codes.includes("privacy.phone"));
  assert.ok(codes.includes("privacy.location"));
  assert.ok(codes.includes("privacy.geohash"));
});

test("rejects malformed event and tag containers", () => {
  assert.equal(validateListing(null).counts.errors, 1);
  assert.equal(validateListing({ kind: 30402, content: "", tags: "bad" }).counts.errors, 1);
  assert.ok(validateListing({ kind: 30402, content: "", tags: [["d"]] }).issues.some((item) => item.code === "tag.shape"));
});

