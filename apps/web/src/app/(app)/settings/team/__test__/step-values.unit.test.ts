import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { StepValuesCard, TURN_OFF_CONSEQUENCE, type StepValuesCardProps } from "../step-values";

const noop = () => {};

const card = (overrides: Partial<StepValuesCardProps>) =>
  renderToStaticMarkup(
    createElement(StepValuesCard, {
      keep: false,
      days: 30,
      canChange: true,
      confirmingOff: false,
      busy: false,
      error: null,
      onChange: noop,
      onAskOff: noop,
      onCancelOff: noop,
      ...overrides,
    }),
  );

/** React escapes an apostrophe in text as `&#x27;`. */
const escaped = (text: string) => text.replace(/'/g, "&#x27;").replace(/"/g, "&quot;");

describe("the step-values setting", () => {
  it("says what an off team's runs keep, and that test runs keep their values", () => {
    const off = card({ keep: false, days: 30 });
    expect(off).toContain("Off: runs keep where each step ran, not what it saw.");
    expect(off).toContain(
      "Runs you start to test keep what each step saw either way, for 7 days when they succeed, and 30 days when they fail.",
    );
    expect(off).toContain('aria-checked="false"');
  });

  it("says for how long an on team's runs keep what they saw", () => {
    const on = card({ keep: true, days: 90 });
    expect(on).toContain("On: runs keep what each step saw for 7 days when they succeed, and 90 days when they fail, then delete it.");
    expect(on).toContain('aria-checked="true"');
    expect(on).toMatch(/aria-pressed="true"[^>]*>90 days/);
  });

  it("says one period when the team keeps values no longer than a succeeded run does", () => {
    const seven = card({ keep: true, days: 7 });
    expect(seven).toContain("On: runs keep what each step saw for 7 days, then delete it.");
    expect(seven).toContain("Runs you start to test keep what each step saw either way, for 7 days.");
  });

  it("asks a second time before turning values off, saying what is deleted", () => {
    const confirming = card({ keep: true, confirmingOff: true });
    expect(confirming).toContain(escaped(TURN_OFF_CONSEQUENCE));
    expect(TURN_OFF_CONSEQUENCE).toContain("deleted within the hour");
    expect(confirming).toContain('data-testid="step-values-confirm-off"');
    expect(confirming).not.toContain('data-testid="step-values-switch"');
  });

  it("offers no change to a member who is not an admin", () => {
    const readOnly = card({ canChange: false, keep: true, confirmingOff: true });
    expect(readOnly).toContain("Only team admins can change it.");
    expect(readOnly).not.toContain('data-testid="step-values-switch"');
    expect(readOnly).not.toContain('data-testid="step-values-confirm-off"');
  });

  it("shows why a change failed", () => {
    expect(card({ error: "Only a team admin can change whether runs keep step values." })).toContain(
      'data-testid="step-values-error"',
    );
  });
});
