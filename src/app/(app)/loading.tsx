// Speed pass: shown at once while any other page (planner, search, account,
// admin) loads. Boards and a board have their own, closer-looking versions.
import { PageSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return <PageSkeleton />;
}
