import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { countOpenedDay } from "@/design/Hint";
import { ThemeProvider, useTheme } from "@/design/theme";
import { SignInFlow } from "@/auth/SignInFlow";
import { stepFor } from "@/lib/account";
import { SessionProvider, useSession } from "@/lib/session";
import { BirthDateStep } from "@/onboarding/BirthDateStep";
import { Onboarding } from "@/onboarding/Onboarding";
import { UsernameStep } from "@/onboarding/UsernameStep";
import { Splash } from "@/shell/Splash";

void countOpenedDay();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider><Gate /></SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Sign in and setup come before every screen, whichever link opened the app. */
function Gate() {
  const { colours, isDark } = useTheme();
  const { account, error, refresh } = useSession();
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      {screen()}
    </>
  );
  function screen() {
    if (!account) return <Splash error={error} onRetry={() => void refresh()} />;
    switch (stepFor(account)) {
      case "signIn": return <SignInFlow />;
      case "username": return <UsernameStep name={account.displayName} onDone={refresh} />;
      case "birthDate": return <BirthDateStep onDone={refresh} />;
      case "onboarding": return <Onboarding userId={account.userId ?? ""} onDone={refresh} />;
      case "app": return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colours.ground } }} />;
    }
  }
}
