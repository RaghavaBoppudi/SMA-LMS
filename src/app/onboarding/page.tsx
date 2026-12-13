import { redirect } from "next/navigation";
import { getViewer } from "@/lib/queries";
import { Hd } from "@/components/ui";
import { OnboardForm } from "./OnboardForm";

export default async function Onboarding() {
  const v = await getViewer();
  if (!v) redirect("/login");
  if (v.onboarded_at) redirect("/");
  return (
    <div className="onb">
      <div className="box">
        <Hd t="A few details" s="So your instructor knows who you are. This takes a minute." />
        <OnboardForm name={v.full_name} email={v.email} phone={v.phone ?? ""} tz={v.time_zone} />
      </div>
    </div>
  );
}
