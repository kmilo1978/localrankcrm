import { DEFAULT_BRANDING } from "@/lib/branding";
import { AppNav } from "@/components/app-nav";
import { PageHelp } from "@/components/page-help";
import { AiAssistant } from "@/components/ai-assistant";
import { BlurWrapper } from "@/components/blur-wrapper";
import { GlobalSearch } from "@/components/global-search";
import { UpdateBanner } from "@/components/update-banner";
import { UndoToast } from "@/components/undo-toast";
import { PwaProvider } from "@/components/pwa-provider";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { BiometricLockGate } from "@/components/biometric-lock";

export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AppNav branding={DEFAULT_BRANDING} userName="Admin" role="owner" />
      <main className="min-w-0 flex-1 overflow-y-auto pb-16 md:pb-0"><BlurWrapper>{children}</BlurWrapper></main>
      <PwaProvider />
      <MobileBottomNav />
      <UpdateBanner />
      <GlobalSearch />
      <PageHelp />
      <AiAssistant />
      <UndoToast />
      <BiometricLockGate />
    </div>
  );
}
