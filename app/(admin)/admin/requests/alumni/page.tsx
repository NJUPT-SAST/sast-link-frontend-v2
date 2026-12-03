"use client";

import { Suspense } from "react";

import { DotLoading } from "@/components/ui/dot-loading";
import { AlumniRequestQueue } from "@/components/admin/alumni-request-queue";

export default function AdminAlumniRequestsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-40 items-center justify-center">
          <DotLoading />
        </div>
      }
    >
      <AlumniRequestQueue />
    </Suspense>
  );
}
