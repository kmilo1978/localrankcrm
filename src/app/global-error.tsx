"use client";

import { useEffect } from "react";
import { GlobalRecoveryScreen } from "@/components/client-recovery";
import { reportClientError } from "@/lib/client-error-report";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reportClientError(error, "global"); }, [error]);
  return <GlobalRecoveryScreen error={error} reset={reset} />;
}
