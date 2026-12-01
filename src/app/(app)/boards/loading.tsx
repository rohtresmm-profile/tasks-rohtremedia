// Speed pass: shown at once while the boards list loads.
import { PageSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return <PageSkeleton tiles={4} />;
}
