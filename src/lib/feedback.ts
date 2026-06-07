import { supabase } from "./supabase";
import { useAuthStore } from "../store/auth";

export async function submitFeedback(
  message: string,
  email: string
): Promise<void> {
  if (!supabase) throw new Error("Niet verbonden met de server");
  const user = useAuthStore.getState().user;
  const version =
    typeof __APP_COMMIT__ === "string" ? __APP_COMMIT__.slice(0, 7) : "";
  const { error } = await supabase.from("feedback").insert({
    user_id: user?.id ?? null,
    email: email.trim() || null,
    app: "desktop",
    version,
    message: message.trim(),
  });
  if (error) throw new Error(error.message);
}
