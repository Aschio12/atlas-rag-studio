import { Compass } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-5">
      <EmptyState
        className="w-full"
        icon={<Compass className="size-6" aria-hidden />}
        title="There's nothing at this address"
        description="The page may have moved, or the link may be wrong."
        action={
          <Button asChild variant="accent">
            <Link href="/">Go to Atlas Studio</Link>
          </Button>
        }
      />
    </main>
  );
}
