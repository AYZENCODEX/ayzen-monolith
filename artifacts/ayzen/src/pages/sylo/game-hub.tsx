/** Route entry for /vault/game/{dashboard|credentials|info}. */
import { EntryHub } from "./entry-hub";
export default function GameHub() { return <EntryHub kind="game" />; }
