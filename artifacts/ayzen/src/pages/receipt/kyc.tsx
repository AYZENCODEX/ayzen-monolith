/** pages/receipt/kyc.tsx — public KYC account receipt (/receipt/kyc/:token). */
import { kycReceiptApi } from "@/lib/receipt-api";
import { EntryReceipt } from "./entry";

export default function KycReceiptPublic() { return <EntryReceipt api={kycReceiptApi} />; }
