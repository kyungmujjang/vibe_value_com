import ScoreClient from "@/components/ScoreClient";
import { writeEnabled } from "@/lib/session";

export const dynamic = "force-dynamic";

export default function ScorePage() {
  return <ScoreClient canShare={writeEnabled()} />;
}
