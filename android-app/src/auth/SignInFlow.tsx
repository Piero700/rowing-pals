import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { BackHandler, View } from "react-native";
import { EmailNotConfirmedError, MINIMUM_PASSWORD_LENGTH, resendSignupCode, resetWithCode, sendReset, signIn, verifySignupCode } from "@web/auth/authService";
import { isOldEnough, TOO_YOUNG_MESSAGE } from "@web/rules/age";
import { isEmail, problem } from "@web/rules/username";
import { GlassButton, PrimaryButton, TextButton } from "@/design/Buttons";
import { DateField } from "@/design/DateField";
import { Group, GroupField, GroupNote } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { useSession } from "@/lib/session";
import { getSupabase, isConfigured } from "@/lib/supabase";
import { AuthFrame } from "./AuthFrame";
import { CodeField, isCompleteCode } from "./CodeField";
import { continueWithGoogle } from "./google";
import { GoogleG } from "./GoogleG";
import { createAccount, finishProfile, suggestedUsername } from "./signUp";
import { useAction } from "./useAction";
import { UsernameNote, useUsernameFree } from "./UsernameNote";

type Step = "signIn" | "signUp" | "verify" | "forgot" | "newPassword";
const BACK: Record<Step, Step | null> = { signIn: null, signUp: "signIn", verify: "signUp", forgot: "signIn", newPassword: "forgot" };
const TERMS = "https://rowingpals.com/terms";
const PRIVACY = "https://rowingpals.com/privacy";
export const startingBirthDate = () => new Date(new Date().getFullYear() - 20, 0, 1);

export function SignInFlow() {
  const { refresh } = useSession();
  const { busy, error, setError, run } = useAction();
  const [step, setStep] = useState<Step>("signIn");
  const [notice, setNotice] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [typedUsername, setTypedUsername] = useState<string | null>(null);
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const email = identifier.trim().toLowerCase();
  const username = typedUsername ?? (name.trim() ? suggestedUsername(name) : "");
  const free = useUsernameFree(step === "signUp" ? username : "");
  const tooYoung = birthDate !== null && !isOldEnough(birthDate, new Date());

  const go = (next: Step, say: string | null = null) => {
    setStep(next);
    setError(null);
    setNotice(say);
    if (next === "verify" || next === "newPassword") setCode("");
  };

  const back = BACK[step];
  useEffect(() => {
    if (!back) return;
    const listening = BackHandler.addEventListener("hardwareBackPress", () => {
      setStep(back);
      setError(null);
      setNotice(null);
      return true;
    });
    return () => listening.remove();
  }, [back, setError]);

  const enter = () => run(async () => {
    try {
      await signIn(getSupabase(), identifier, password);
    } catch (e) {
      if (!(e instanceof EmailNotConfirmedError)) throw e;
      await resendSignupCode(getSupabase(), email).catch(() => undefined);
      return go("verify", `Confirm your email first: we’ve sent a new code to ${email}.`);
    }
    await refresh();
  });
  const create = () => run(async () => {
    if (!birthDate) return;
    const signedIn = await createAccount(getSupabase(), { name, username, email, password, birthDate });
    if (signedIn) await refresh();
    else go("verify");
  });
  const verify = () => run(async () => {
    await verifySignupCode(getSupabase(), email, code);
    await finishProfile(getSupabase());
    await refresh();
  });
  const sendCode = () => run(async () => {
    await sendReset(getSupabase(), identifier);
    setNewPassword("");
    go("newPassword");
  });
  const resend = () => run(async () => {
    if (step === "verify") await resendSignupCode(getSupabase(), email);
    else await sendReset(getSupabase(), identifier);
    setNotice(isEmail(identifier) ? `We’ve sent a new code to ${email}.` : "We’ve sent a new code.");
  });
  const reset = () => run(async () => {
    await resetWithCode(getSupabase(), identifier, code, newPassword);
    await refresh();
  });
  const google = () => run(async () => {
    if (await continueWithGoogle(getSupabase())) await refresh();
  });

  const said = (
    <>
      {notice ? <Txt colour="inkSecondary">{notice}</Txt> : null}
      {error ? <Txt colour="error" accessibilityLiveRegion="polite">{error}</Txt> : null}
      {isConfigured ? null : <Txt colour="error">This build has no server address, so nobody can sign in to it.</Txt>}
    </>
  );
  const goBack = back ? () => go(back) : undefined;
  const identifierField = (
    <GroupField placeholder={step === "signUp" ? "Email" : "Email or username"} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false}
      keyboardType="email-address" autoComplete={step === "signUp" ? "email" : "username"} />
  );
  const social = (
    <View style={{ gap: space.section, marginTop: "auto" }}>
      <OrLine />
      <GlassButton title="Continue with Google" leading={<GoogleG />} onPress={google} disabled={busy} />
      <Txt kind="meta" colour="inkSecondary" style={{ textAlign: "center" }}>
        By continuing with Google you agree to the <Link to={TERMS}>Terms of Service</Link> and <Link to={PRIVACY}>Privacy Policy</Link>.
      </Txt>
    </View>
  );

  if (step === "verify") {
    return (
      <AuthFrame title="Check your email" note={`We’ve sent a code to ${email}. Enter it to confirm your email and start.`} onBack={goBack}>
        <CodeField code={code} onChange={setCode} />
        <PrimaryButton title="Confirm email" onPress={verify} busy={busy} disabled={!isCompleteCode(code)} />
        <TextButton title="Resend code" onPress={resend} disabled={busy} />
        <Txt kind="meta" colour="inkSecondary">Can’t find it? Check your junk folder. The code works for an hour.</Txt>
        {said}
      </AuthFrame>
    );
  }
  if (step === "forgot") {
    return (
      <AuthFrame title="Reset your password" note="Enter your email or username and we’ll send a code to reset your password." onBack={goBack}>
        <Group>{identifierField}</Group>
        <PrimaryButton title="Send code" onPress={sendCode} busy={busy} disabled={!email} />
        {said}
      </AuthFrame>
    );
  }
  if (step === "newPassword") {
    const sentTo = isEmail(identifier) ? email : "the email on that account";
    return (
      <AuthFrame title="Choose a new password" note={`Enter the code we sent to ${sentTo}, then your new password.`} onBack={goBack}>
        <CodeField code={code} onChange={setCode} />
        <Group footer={newPassword && newPassword.length < MINIMUM_PASSWORD_LENGTH ? `At least ${MINIMUM_PASSWORD_LENGTH} characters.` : null}>
          <GroupField placeholder="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoComplete="new-password" />
        </Group>
        <PrimaryButton title="Set new password" onPress={reset} busy={busy} disabled={!isCompleteCode(code) || newPassword.length < MINIMUM_PASSWORD_LENGTH} />
        <TextButton title="Resend code" onPress={resend} disabled={busy} />
        {said}
      </AuthFrame>
    );
  }
  if (step === "signUp") {
    const ready = name.trim() && !problem(username) && free !== false && birthDate && !tooYoung && isEmail(identifier) && password.length >= MINIMUM_PASSWORD_LENGTH && agreed;
    return (
      <AuthFrame title="Create your account" note="Your feed, leaderboards and squad live here." onBack={goBack}>
        <View style={{ gap: space.tight }}>
          <Group>
            <GroupField placeholder="Display name" value={name} onChangeText={setName} maxLength={40} autoComplete="name" autoCapitalize="words" />
            <GroupField placeholder="Username" value={username} onChangeText={setTypedUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username-new" />
            <DateField label="Date of birth" value={birthDate} onChange={setBirthDate} startAt={startingBirthDate()} max={new Date()} />
            {identifierField}
            <GroupField placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
          </Group>
          <UsernameNote text={username} free={free} />
          {tooYoung ? <GroupNote error>{TOO_YOUNG_MESSAGE}</GroupNote> : null}
          {password && password.length < MINIMUM_PASSWORD_LENGTH ? <GroupNote>{`Password: at least ${MINIMUM_PASSWORD_LENGTH} characters.`}</GroupNote> : null}
        </View>
        <Agree on={agreed} onChange={setAgreed} />
        <PrimaryButton title="Sign up" onPress={create} busy={busy} disabled={!ready} />
        <TextButton title="Already have an account? Sign in" onPress={() => go("signIn")} />
        {said}
        {social}
      </AuthFrame>
    );
  }
  return (
    <AuthFrame title="Sign in" note="Your feed, leaderboards and squad live here.">
      <View>
        <Group>
          {identifierField}
          <GroupField placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" onSubmitEditing={() => email && password && void enter()} />
        </Group>
        <TextButton title="Forgot password?" onPress={() => go("forgot")} align="flex-start" />
      </View>
      <PrimaryButton title="Sign in" onPress={enter} busy={busy} disabled={!email || !password} />
      <TextButton title="New here? Create an account" onPress={() => go("signUp")} />
      {said}
      {social}
    </AuthFrame>
  );
}

function Link({ to, children }: { to: string; children: string }) {
  return <Txt kind="meta" colour="brand" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(to)} style={{ textDecorationLine: "underline" }}>{children}</Txt>;
}

export function OrLine() {
  const colours = useColours();
  const rule = <View style={{ flex: 1, height: size.hairline, backgroundColor: colours.line }} />;
  return <View style={{ flexDirection: "row", alignItems: "center", gap: space.loose }}>{rule}<Txt kind="meta" colour="inkSecondary">or</Txt>{rule}</View>;
}

function Agree({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.gap }}>
      <Press accessibilityRole="checkbox" accessibilityLabel="Agree to the Terms of Service and Privacy Policy" accessibilityState={{ checked: on }} onPress={() => onChange(!on)}
        style={{ width: size.tap, height: size.tap, alignItems: "center", justifyContent: "center" }}>
        <Icon name={on ? "checkboxOn" : "checkbox"} colour={on ? "brand" : "inkSecondary"} />
      </Press>
      <Txt style={{ flex: 1 }}>I agree to the <Link to={TERMS}>Terms of Service</Link> and <Link to={PRIVACY}>Privacy Policy</Link>.</Txt>
    </View>
  );
}
