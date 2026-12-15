"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function ApiConfiguration() {
  const router = useRouter();
  useEffect(() => { router.replace("/apiconfiguration/tcs"); }, [router]);
  return null;
}
