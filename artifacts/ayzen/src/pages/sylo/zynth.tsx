/**
 * pages/sylo/zynth.tsx — /vault/zynth
 * Sylo's own Zynth AI page: Sylo page frame + the shared chat engine docked in a card.
 */
import { AiChat } from "@/components/ai-chat";

export default function SyloZynth() {
  return (
    <div className="stack page-enter">
      <div className="ph"><div><div className="eb">Zynth AI</div><h1>Ask Zynth</h1><p>Answers from your own vault data — entities, local accounts, KYC and more.</p></div></div>
      <div className="card" style={{ height: "calc(100vh - 230px)", minHeight: 420, overflow: "hidden", padding: 0 }}>
        <AiChat standalone />
      </div>
    </div>
  );
}
