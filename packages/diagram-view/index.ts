/**
 * The automation diagram: ONE rendering, every mount. The editor's Diagram tab,
 * the story link page and the chat app show the same BPMN file the server drew
 * from the checked program, with the same panel for the selected step.
 */

export * from './view';
export { describeStep, type StepRow, type StepSheet } from './describe-step';
export { StepPanel } from './step-panel';
export { AutomationDiagram } from './automation-diagram';
export { Banner, Problems, ValidityNotice } from './notices';
export { gestureStep, type TouchPoint } from './gestures';
export { ExpandButton, StepCard, nextExpanded, type FocusAction } from './focus-mode';
