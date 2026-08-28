const SINGLETON_TAGS = new Set([
  "d",
  "title",
  "summary",
  "published_at",
  "location",
  "price",
  "status",
  "type",
  "visibility",
  "stock",
]);

const TYPE_VALUES = new Set(["simple", "variable", "variation"]);
const FORMAT_VALUES = new Set(["digital", "physical"]);
const VISIBILITY_VALUES = new Set(["hidden", "on-sale", "pre-order"]);
const STATUS_VALUES = new Set(["active", "sold"]);

function issue(level, code, message) {
  return { level, code, message };
}

function firstTag(tags, name) {
  return tags.find((tag) => tag[0] === name);
}

function isUnixTimestamp(value) {
  return /^\d{9,12}$/.test(value) && Number(value) > 0;
}

export function validateListing(input) {
  const issues = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { issues: [issue("error", "event.object", "The input must be one JSON event object.")], counts: { errors: 1, warnings: 0, notes: 0 } };
  }

  if (![30402, 30403].includes(input.kind)) {
    issues.push(issue("error", "event.kind", "Use kind 30402 for an active listing or 30403 for a draft/inactive listing."));
  }
  if (typeof input.content !== "string") {
    issues.push(issue("error", "event.content", "The content field must be a Markdown string."));
  }
  if (!Array.isArray(input.tags)) {
    issues.push(issue("error", "event.tags", "The tags field must be an array."));
    return summarize(issues);
  }

  const tags = input.tags;
  tags.forEach((tag, index) => {
    if (!Array.isArray(tag) || tag.length < 2 || tag.some((value) => typeof value !== "string")) {
      issues.push(issue("error", "tag.shape", `Tag ${index + 1} must be an array of at least two strings.`));
    }
  });
  const validTags = tags.filter((tag) => Array.isArray(tag) && tag.length >= 2 && tag.every((value) => typeof value === "string"));

  for (const name of ["d", "title", "price"]) {
    const matches = validTags.filter((tag) => tag[0] === name);
    if (matches.length === 0) issues.push(issue("error", `tag.${name}.missing`, `Missing required ${name} tag for the e-commerce extension.`));
    if (matches.length > 1) issues.push(issue("error", `tag.${name}.duplicate`, `Use exactly one ${name} tag.`));
  }

  for (const name of SINGLETON_TAGS) {
    const count = validTags.filter((tag) => tag[0] === name).length;
    if (count > 1 && !["d", "title", "price"].includes(name)) {
      issues.push(issue("warning", `tag.${name}.duplicate`, `Multiple ${name} tags may be interpreted inconsistently.`));
    }
  }

  const d = firstTag(validTags, "d");
  if (d && d[1].trim() === "") issues.push(issue("error", "tag.d.empty", "The d identifier cannot be empty."));

  const title = firstTag(validTags, "title");
  if (title && title[1].trim() === "") issues.push(issue("error", "tag.title.empty", "The title cannot be empty."));
  if (title && title[1].length > 120) issues.push(issue("warning", "tag.title.long", "The title is over 120 characters and may truncate in clients."));

  const price = firstTag(validTags, "price");
  if (price) {
    const amount = Number(price[1]);
    if (price.length < 3) issues.push(issue("error", "tag.price.currency", "The price tag needs an amount and currency."));
    if (!Number.isFinite(amount) || amount < 0) issues.push(issue("error", "tag.price.amount", "The price amount must be a non-negative number."));
    if (price[2] && !/^[A-Za-z0-9]{3,8}$/.test(price[2])) issues.push(issue("warning", "tag.price.code", "Review the currency code; NIP-99 expects an ISO 4217 or similar code."));
  }

  const publishedAt = firstTag(validTags, "published_at");
  if (publishedAt && !isUnixTimestamp(publishedAt[1])) issues.push(issue("error", "tag.published_at", "published_at must be a Unix timestamp string."));
  if (!publishedAt && input.kind === 30402) issues.push(issue("warning", "tag.published_at.missing", "Add published_at for better NIP-99 interoperability."));

  const type = firstTag(validTags, "type");
  if (type && !TYPE_VALUES.has(type[1])) issues.push(issue("error", "tag.type.value", "type must be simple, variable, or variation."));
  if (type && type[2] && !FORMAT_VALUES.has(type[2])) issues.push(issue("error", "tag.type.format", "Product format must be digital or physical."));

  const visibility = firstTag(validTags, "visibility");
  if (visibility && !VISIBILITY_VALUES.has(visibility[1])) issues.push(issue("error", "tag.visibility", "visibility must be hidden, on-sale, or pre-order."));

  const status = firstTag(validTags, "status");
  if (status && !STATUS_VALUES.has(status[1])) issues.push(issue("error", "tag.status", "NIP-99 status should be active or sold."));

  const stock = firstTag(validTags, "stock");
  if (stock && (!/^\d+$/.test(stock[1]) || Number(stock[1]) < 0)) issues.push(issue("error", "tag.stock", "stock must be a non-negative integer string."));

  for (const image of validTags.filter((tag) => tag[0] === "image")) {
    try {
      const url = new URL(image[1]);
      if (!new Set(["https:", "http:"]).has(url.protocol)) throw new Error("bad protocol");
    } catch {
      issues.push(issue("error", "tag.image.url", "Each image tag needs a valid HTTP(S) URL."));
    }
    if (image[2] && !/^\d+x\d+$/.test(image[2])) issues.push(issue("warning", "tag.image.dimensions", "Image dimensions should use WIDTHxHEIGHT, for example 1200x1200."));
  }

  const format = type?.[2] || "digital";
  if (format === "digital") {
    if (firstTag(validTags, "location")) issues.push(issue("warning", "privacy.location", "This digital listing publishes a human-readable location. Remove it unless it is necessary."));
    if (firstTag(validTags, "g")) issues.push(issue("warning", "privacy.geohash", "This digital listing publishes a geohash. Remove it unless location is necessary."));
  }

  const privacyText = [
    input.content,
    ...validTags
      .filter((tag) => !new Set(["published_at", "price", "stock", "image"]).has(tag[0]))
      .flatMap((tag) => tag.slice(1)),
  ].filter((value) => typeof value === "string").join("\n");
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(privacyText)) issues.push(issue("warning", "privacy.email", "A public email-like value was found. Confirm that it is intentionally public."));
  if (/(?:\+?\d[\d .()-]{8,}\d)/.test(privacyText)) issues.push(issue("warning", "privacy.phone", "A phone-like number was found. Confirm that it is intentionally public."));

  if (!firstTag(validTags, "summary")) issues.push(issue("note", "tag.summary.missing", "A short summary can improve listing previews."));
  if (validTags.filter((tag) => tag[0] === "t").length === 0) issues.push(issue("note", "tag.category.missing", "Add one or more t tags to support category discovery."));
  if (validTags.filter((tag) => tag[0] === "image").length === 0) issues.push(issue("note", "tag.image.missing", "An image tag can improve marketplace previews."));

  return summarize(issues);
}

function summarize(issues) {
  return {
    issues,
    counts: {
      errors: issues.filter((item) => item.level === "error").length,
      warnings: issues.filter((item) => item.level === "warning").length,
      notes: issues.filter((item) => item.level === "note").length,
    },
  };
}
