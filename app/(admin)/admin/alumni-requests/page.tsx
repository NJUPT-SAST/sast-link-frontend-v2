import { redirect } from "next/navigation";

// The static-export redirect cannot carry the query along, so on hosts without
// the server-side redirect (container.Caddyfile) a bookmarked filter lands on the
// unfiltered queue.
export default function AdminAlumniRequestsPage() {
  return redirect("/admin/requests/alumni");
}
