import { DEFAULT_BRANDING } from "@/lib/branding";
import { AppNav } from "@/components/app-nav";
import { PageHelp } from "@/components/page-help";
import { AiAssistant } from "@/components/ai-assistant";
import { BackupReminder } from "@/components/backup-reminder";
import { BlurWrapper } from "@/components/blur-wrapper";
import { GlobalSearch } from "@/components/global-search";
import { UndoToast } from "@/components/undo-toast";
import { PwaProvider } from "@/components/pwa-provider";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { BiometricLockGate } from "@/components/biometric-lock";
import { MeetingReminderPopup } from "@/components/meeting-reminder-popup";
import { ReminderPopup } from "@/components/reminder-popup";
import { ComposioSync } from "@/components/composio-sync";
import { DeadlineAlertPopup } from "@/components/deadline-alert-popup";
import { ClientRecoveryBoundary } from "@/components/client-recovery";

export default function PreviewLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <ClientRecoveryBoundary module="preview"><div className="flex h-screen overflow-hidden bg-background">
      <AppNav branding={DEFAULT_BRANDING} userName="Demo User" role="owner" />
      <main className="min-w-0 flex-1 overflow-y-auto pb-16 md:pb-0"><BlurWrapper>{children}</BlurWrapper></main>
      <PwaProvider />
      <MobileBottomNav />
      <GlobalSearch />
      <PageHelp />
      <AiAssistant />
      <BackupReminder />
      <UndoToast />
      <BiometricLockGate />
      <MeetingReminderPopup />
      <ReminderPopup />
      <ComposioSync />
      <DeadlineAlertPopup />
    </div></ClientRecoveryBoundary>
  );
}
