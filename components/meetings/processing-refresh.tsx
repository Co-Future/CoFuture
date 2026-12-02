"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reloads the page every 5 seconds while the meeting is being processed. */
export function ProcessingRefresh() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
