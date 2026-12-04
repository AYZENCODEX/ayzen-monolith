/** pages/receipt/game.tsx — public Game account receipt (/receipt/game/:token). */
import { gameReceiptApi } from "@/lib/receipt-api";
import { EntryReceipt } from "./entry";

export default function GameReceiptPublic() { return <EntryReceipt api={gameReceiptApi} />; }
