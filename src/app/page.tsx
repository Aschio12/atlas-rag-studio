"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { RouteSplash } from "@/components/route-splash";
import { useAuth } from "@/lib/auth";

/** There is nothing at the root of its own: signed-in people go to their workspaces, others to sign in. */
export default function Root() {
  const { status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "authenticated") router.replace("/w");
    if (status === "anonymous") router.replace("/login");
  }, [status, router]);
  return <RouteSplash label="Opening Atlas Studio" />;
}
