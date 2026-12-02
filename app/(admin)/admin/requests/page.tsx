import { redirect } from "next/navigation";

// The queue centre's index resolves to the first kind; kinds live as path
// segments so a list's URL-synced filters never rewrite the kind away.
export default function AdminRequestsIndexPage() {
  return redirect("/admin/requests/alumni");
}
