"use client";

import "./page.css";

import { AutomationDiagram } from "../automation-diagram";
import { ValidityNotice } from "../notices";
import type { DiagramView } from "../view";

/**
 * The whole page a story link opens: whose product this is, which automation
 * you are looking at, whether it is working, and the diagram with its step
 * panel. No navigation and no code: the person holding the link is being
 * shown what an automation does.
 */
export function DiagramPage({ view }: { view: DiagramView }) {
  return (
    <div className="lf-page">
      <header className="lf-page__head">
        <h1 className="lf-page__name">{view.movement.name}</h1>
        <span className="lf-page__brand">listen-fire</span>
      </header>
      <p className="lf-page__what">What this automation does</p>
      <div className="lf-diagram">
        <ValidityNotice validity={view.movement.validity} />
      </div>
      <div className="lf-page__diagram">
        <AutomationDiagram view={view} layout="fill" />
      </div>
    </div>
  );
}
