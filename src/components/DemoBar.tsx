import { getViewer } from "@/lib/queries";
import { DemoBarClient } from "./DemoBarClient";

/** Mock mode only: the prototype's "View as" switcher. */
export async function DemoBar() {
  const v = await getViewer();
  return <DemoBarClient role={v?.role ?? null} />;
}
