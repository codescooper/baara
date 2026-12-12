import { redirect } from "next/navigation";

// The workshop is a section of the shop (menu « Atelier »); the old address keeps working.
export default function Atelier() {
  redirect("/boutique?view=atelier");
}
