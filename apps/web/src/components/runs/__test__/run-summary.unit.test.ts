import { describeTraceEntry, isTraceEntry, prettyTarget, traceSeverity } from "../run-summary";

describe("the summary's trace phrases", () => {
  it("a field the event lacks names what it carries, when it was kept", () => {
    expect(describeTraceEntry({ kind: "field_miss", binding: "m", field: "Subj", available: ["Subject", "From"] })).toBe(
      "Read m.Subj, but this event has no “Subj” — it carries: Subject, From",
    );
    expect(describeTraceEntry({ kind: "field_miss", binding: "m", field: "Subj" })).toBe("Read m.Subj, but this event has no “Subj”.");
    expect(traceSeverity({ kind: "field_miss", binding: "m", field: "Subj" })).toBe("warn");
  });

  it("an extraction says what it read out, and warns on dropped records and continued answers", () => {
    const entry = { kind: "extraction" as const, inputChars: 1200, emissions: { Company: 2 }, dropped: { Company: 1 } };
    expect(describeTraceEntry(entry)).toBe("Extraction over 1,200 characters → Company: 2 (1 with no values — dropped)");
    expect(traceSeverity(entry)).toBe("warn");
    expect(describeTraceEntry({ kind: "extraction", inputChars: 0, emissions: {}, skipped: "empty_source" })).toBe(
      "Extraction skipped — its source text was empty.",
    );
  });

  it("a plugin, a file read and a cut", () => {
    expect(describeTraceEntry({ kind: "plugin", plugin: "web", durationMs: 2400, chars: 5000 })).toBe("web ran in 2s, 5,000 characters back");
    expect(describeTraceEntry({ kind: "read", name: "deck.pdf", unreadable: "no_text" })).toBe("Couldn’t read “deck.pdf” — there is no text in it.");
    expect(describeTraceEntry({ kind: "chunks", pieces: 3, sizes: [10, 20, 5], unit: "chars", mode: "size" })).toBe(
      "Cut into 3 pieces of up to 20 characters.",
    );
  });

  it("an AI call, with or without the prompt kept", () => {
    expect(describeTraceEntry({ kind: "ai", prompt: "Is this a pitch?", hasValue: true })).toBe("AI(“Is this a pitch?”) produced a value");
    expect(describeTraceEntry({ kind: "ai", hasValue: false })).toBe("The AI decided nothing applies (no value)");
  });

  it("a condition and a walk", () => {
    expect(describeTraceEntry({ kind: "gate", outcome: false })).toBe("A condition didn’t match — its block was skipped.");
    expect(describeTraceEntry({ kind: "block", root: "crm-[c:Companies]->", positions: 1 })).toBe("crm-[c:Companies]-> ran over 1 item");
  });

  it("describes only the kinds it knows", () => {
    expect(isTraceEntry({ kind: "gate", outcome: true })).toBe(true);
    expect(isTraceEntry({ kind: "statement" })).toBe(false);
    expect(isTraceEntry(null)).toBe(false);
  });

  it("names a write's target by its record type", () => {
    expect(prettyTarget("slack:message")).toBe("Message");
    expect(prettyTarget("attio:list_entries")).toBe("List Entries");
  });
});
