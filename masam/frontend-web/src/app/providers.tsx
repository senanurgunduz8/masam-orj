"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { SessionProvider, useSession } from "@/lib/session";
import { Loading, Toaster } from "@/components/ui";
import { TrainingProvider } from "@/lib/training-store";
import { SettingsProvider } from "@/lib/settings-store";
import { QualityProvider } from "@/lib/quality-store";
import { AssistantProvider } from "@/lib/assistant/store";

function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/login";

  useEffect(() => {
    if (!loading && !user && !isLogin) router.replace("/login");
  }, [loading, user, isLogin, router]);

  if (!isLogin && (loading || !user)) return <Loading />;
  return <>{children}</>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <AuthGate><SettingsProvider><TrainingProvider><QualityProvider><AssistantProvider>{children}</AssistantProvider></QualityProvider></TrainingProvider></SettingsProvider></AuthGate>
      <Toaster />
    </SessionProvider>
  );
}
