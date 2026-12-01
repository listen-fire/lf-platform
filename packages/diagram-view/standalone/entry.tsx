import { createRoot } from "react-dom/client";

import type { DiagramView } from "../view";
import { DiagramPage } from "./page";

/**
 * The link page's entry: read the view the server inlined, draw it.
 *
 * The page fetches nothing. Everything it needs was drawn server-side and
 * written into the document, so the link works with no session, no API call
 * and no second round trip.
 */
const DATA_ID = "diagram-data";
const ROOT_ID = "diagram-root";

const data = document.getElementById(DATA_ID)?.textContent;
const root = document.getElementById(ROOT_ID);

if (data && root) {
  const view: DiagramView = JSON.parse(data);
  createRoot(root).render(<DiagramPage view={view} />);
}
