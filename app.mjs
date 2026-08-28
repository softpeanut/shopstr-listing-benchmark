import { validateListing } from "./validator.mjs";

const input = document.querySelector("#listing-json");
const button = document.querySelector("#check-listing");
const sampleButton = document.querySelector("#load-sample");
const summary = document.querySelector("#check-summary");
const results = document.querySelector("#check-results");

const sample = {
  kind: 30402,
  created_at: 1787893200,
  content: "Offline listing preflight for NIP-99 sellers.",
  tags: [
    ["d", "listing-preflight"],
    ["title", "NIP-99 listing preflight"],
    ["summary", "Check listing JSON locally before publishing."],
    ["published_at", "1787893200"],
    ["price", "100", "SAT"],
    ["type", "simple", "digital"],
    ["visibility", "on-sale"],
    ["stock", "999"],
    ["t", "digital"],
  ],
};

function render() {
  let parsed;
  try {
    parsed = JSON.parse(input.value);
  } catch (error) {
    summary.textContent = "Invalid JSON";
    results.replaceChildren(makeItem("error", "json.parse", error.message));
    return;
  }

  const report = validateListing(parsed);
  const { errors, warnings, notes } = report.counts;
  summary.textContent = errors === 0
    ? `No blocking errors · ${warnings} warning${warnings === 1 ? "" : "s"} · ${notes} note${notes === 1 ? "" : "s"}`
    : `${errors} blocking error${errors === 1 ? "" : "s"} · ${warnings} warning${warnings === 1 ? "" : "s"} · ${notes} note${notes === 1 ? "" : "s"}`;
  results.replaceChildren(...(report.issues.length
    ? report.issues.map((item) => makeItem(item.level, item.code, item.message))
    : [makeItem("ok", "listing.ready", "The checked fields passed this bounded preflight.")]));
}

function makeItem(level, code, message) {
  const item = document.createElement("li");
  item.className = `result result-${level}`;
  const label = document.createElement("strong");
  label.textContent = `${level.toUpperCase()} · ${code}`;
  const text = document.createElement("span");
  text.textContent = message;
  item.append(label, text);
  return item;
}

button.addEventListener("click", render);
sampleButton.addEventListener("click", () => {
  input.value = JSON.stringify(sample, null, 2);
  render();
});

