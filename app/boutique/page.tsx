import BaaraApp from "../components/BaaraApp";
import { requireChatGPTUser } from "../chatgpt-auth";

export const dynamic = "force-dynamic";

export default async function BoutiquePage() {
  await requireChatGPTUser("/boutique");
  return <BaaraApp />;
}
