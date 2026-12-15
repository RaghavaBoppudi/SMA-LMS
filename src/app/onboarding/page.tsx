import { redirect } from "next/navigation";
import { Hd } from "@/components/PageHeader";
import { getViewer } from "@/lib/queries";

import { OnboardForm } from "./OnboardForm";

export default async function Onboarding() {
  const v = await getViewer();
  if (!v) redirect("/login");
  if (v.onboarded_at) redirect("/");
  return (
    <div className="onb">
      <div className="box">
        <Hd bar={false} t="A few details" />
        <OnboardForm name={v.full_name} email={v.email} phone={v.phone ?? ""} tz={v.time_zone} />
      </div>
    </div>
  );
}
