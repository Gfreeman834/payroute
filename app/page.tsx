import { getDashboardData } from "@/lib/stellar/server";
import { Dashboard } from "./dashboard";

export const dynamic = "force-dynamic";

export default async function Page() {
  const initial = await getDashboardData();
  return <Dashboard initial={initial} />;
}
