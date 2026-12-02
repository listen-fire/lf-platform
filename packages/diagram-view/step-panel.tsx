"use client";

import type { StepFacts } from "@listen-fire/bpmn";
import { badgeOf, describeStep } from "./describe-step";

/**
 * "This step": the selected step's fields, or, with nothing selected, every
 * step as a button. The list is the keyboard and screen reader way into a
 * canvas that has none.
 */
export function StepPanel({
  steps,
  selected,
  onSelect,
}: {
  steps: readonly StepFacts[];
  selected: string | null;
  onSelect(id: string | null): void;
}) {
  const facts = selected === null ? undefined : steps.find((step) => step.id === selected);
  return (
    <aside className="lf-diagram__panel" aria-label="This step">
      <h5 className="lf-diagram__panel-title">This step</h5>
      <div className="lf-diagram__panel-body">{facts === undefined ? <StepList steps={steps} onSelect={onSelect} /> : <StepSheetView facts={facts} onSelect={onSelect} />}</div>
    </aside>
  );
}

function StepList({ steps, onSelect }: { steps: readonly StepFacts[]; onSelect(id: string): void }) {
  if (steps.length === 0) return <p className="lf-diagram__dim">This automation has no steps to show.</p>;
  return (
    <ol className="lf-diagram__steps">
      {steps.map((step) => (
        <li key={step.id}>
          <button type="button" className="lf-diagram__step" onClick={() => onSelect(step.id)}>
            <span className={`lf-diagram__kind lf-diagram__kind--${step.kind}`}>{badgeOf(step.kind)}</span>
            <span className="lf-diagram__step-title">{step.title}</span>
            <span className="lf-diagram__step-line">{step.lines.start}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export function StepSheetView({ facts, onSelect, showBack = true }: { facts: StepFacts; onSelect(id: string | null): void; showBack?: boolean }) {
  const sheet = describeStep(facts);
  return (
    <div className="lf-diagram__sheet">
      {showBack ? (
        <button type="button" className="lf-diagram__back" onClick={() => onSelect(null)}>
          All steps
        </button>
      ) : null}
      <div className="lf-diagram__heading">
        <span className={`lf-diagram__kind lf-diagram__kind--${facts.kind}`}>{sheet.badge}</span>
        <span>{sheet.heading}</span>
      </div>
      <div className="lf-diagram__where">
        {sheet.where}
        {sheet.result === undefined ? null : <span className="lf-diagram__result">→ {sheet.result}</span>}
      </div>
      {sheet.system === undefined ? null : (
        <div className="lf-diagram__system">
          {sheet.system.icon === undefined ? null : <img src={sheet.system.icon} alt="" width={14} height={14} />}
          {sheet.system.name}
        </div>
      )}
      {sheet.rowsTitle === undefined ? null : <div className="lf-diagram__rows-title">{sheet.rowsTitle}</div>}
      {sheet.rows.length === 0 ? null : (
        <dl className="lf-diagram__kv">
          {sheet.rows.map((row, index) => (
            <div key={index} className="lf-diagram__kv-row">
              <dt>{row.label}</dt>
              <dd>
                {row.value}
                {row.note === undefined ? null : <span className="lf-diagram__note">{row.note}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {sheet.source === undefined ? null : <pre className="lf-diagram__source">{sheet.source}</pre>}
      {sheet.builtFrom === undefined ? null : (
        <>
          <div className="lf-diagram__rows-title">Built from</div>
          <dl className="lf-diagram__kv">
            {sheet.builtFrom.map((use) => (
              <div key={use.label} className="lf-diagram__kv-row">
                <dt>{use.label}</dt>
                <dd>
                  <pre className="lf-diagram__source">{use.source}</pre>
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}
