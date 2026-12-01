import { redirect } from "next/navigation";

/**
 * Root route. Opens Vanessa directly to the dashboard for single-user
 * private use.
 */
export default function RootPage() {
  redirect("/dashboard");
}
