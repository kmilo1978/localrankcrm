import { DEFAULT_BRANDING } from "@/lib/branding";
import { AppNav } from "@/components/app-nav";
import { PageHelp } from "@/components/page-help";
import { AiAssistant } from "@/components/ai-assistant";
import { BackupReminder } from "@/components/backup-reminder";
import { BlurWrapper } from "@/components/blur-wrapper";
import { GlobalSearch } from "@/components/global-search";
import { UpdateBanner } from "@/components/update-banner";
import { UndoToast } from "@/components/undo-toast";
import { PwaProvider } from "@/components/pwa-provider";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";

export default function PreviewLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AppNav branding={DEFAULT_BRANDING} userName="Demo User" role="owner" />
      <main className="min-w-0 flex-1 overflow-y-auto pt-14 pb-16 md:pt-0 md:pb-0"><BlurWrapper>{children}</BlurWrapper></main>
      <PwaProvider />
      <MobileBottomNav />
      <UpdateBanner />
      <GlobalSearch />
      <PageHelp />
      <AiAssistant />
      <BackupReminder />
      <UndoToast />
    </div>
  );
}
