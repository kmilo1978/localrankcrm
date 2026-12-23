"use client";

import { useEffect } from "react";
import { RouteRecoveryScreen } from "@/components/client-recovery";
import { reportClientError } from "@/lib/client-error-report";

export default function PreviewRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reportClientError(error, "preview-route"); }, [error]);
  return <RouteRecoveryScreen error={error} reset={reset} module="preview-route" />;
}
