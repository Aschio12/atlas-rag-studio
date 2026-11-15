import { Suspense } from "react";
import { AppFrame } from "@/components/app-frame";
import { RouteSplash } from "@/components/route-splash";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<RouteSplash />}>
      <AppFrame>{children}</AppFrame>
    </Suspense>
  );
}
