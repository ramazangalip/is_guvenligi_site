import { redirect } from "next/navigation";

// Report creation now happens in the guided flow on the home page.
export default function LegacyReportPage() {
  redirect("/");
}
