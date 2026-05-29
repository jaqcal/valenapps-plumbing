import { useState } from "react";
import { login, register } from "../api/api";
import { industryConfig } from "../config/industry";
import valenLogo from "../assets/valen-v-mark.png";

function readInviteTokenFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("invite") || "";

  if (token) {
    params.delete("invite");
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", nextUrl);
  }

  return token;
}

function readBillingNoticeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const billing = params.get("billing") || "";
  if (!billing) return "";

  params.delete("billing");
  const nextSearch = params.toString();
  const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
  window.history.replaceState({}, "", nextUrl);

  return billing === "success"
    ? "Payment received. A platform admin can now approve your company."
    : "Billing checkout was canceled. Log in again to continue plan billing.";
}

const planOptions = [
  {
    key: "basic",
    name: "Basic",
    price: "$49/mo",
    description: industryConfig.corePlanDescription,
  },
  {
    key: "pro",
    name: "Pro",
    price: "Unlock all features",
    description: "Includes premium tools",
  },
];

export default function Login({ onLogin, message }) {
  const [inviteToken] = useState(readInviteTokenFromUrl);
  const [mode, setMode] = useState(inviteToken ? "register" : "login");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorPending, setTwoFactorPending] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [billingPlan, setBillingPlan] = useState("basic");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(readBillingNoticeFromUrl);
  const [billingCheckoutUrl, setBillingCheckoutUrl] = useState("");
  const [billingCheckoutPlan, setBillingCheckoutPlan] = useState("basic");
  const [busy, setBusy] = useState(false);

  const isRegister = mode === "register";
  const isInviteRegister = isRegister && Boolean(inviteToken);

  async function handleSubmit(e) {
  e.preventDefault();
  setError("");
  setNotice("");
  setBillingCheckoutUrl("");
  setBillingCheckoutPlan("basic");

if (isRegister) {
  if (!firstName.trim() || !lastName.trim() || (!isInviteRegister && !companyName.trim())) {
    setError(
      isInviteRegister
        ? "First and last name are required."
        : "First name, last name, and company name are required.",
    );
    return;
  }

  if (password !== confirmPassword) {
    setError("Passwords do not match.");
    return;
  }

  if (password.length < 8) {
    setError("Password must be at least 8 characters.");
    return;
  }

  if (!/[A-Z]/.test(password)) {
    setError("Password must include at least one uppercase letter.");
    return;
  }

  if (!/[0-9]/.test(password)) {
    setError("Password must include at least one number.");
    return;
  }
}

  setBusy(true);

    try {
      if (isRegister) {
        const result = await register(
          email,
          password,
          firstName.trim(),
          lastName.trim(),
          companyName.trim(),
          inviteToken,
          billingPlan,
        );
        if (!isInviteRegister && result?.status === "PENDING") {
          setMode("login");
          if (result.billingCheckoutUrl) {
            setBillingCheckoutUrl(result.billingCheckoutUrl);
            setBillingCheckoutPlan(result.billingPlan === "pro" ? "pro" : "basic");
            setNotice(
              `Account created, please continue to ${result.billingPlan === "pro" ? "Pro" : "Basic"} Plan Billing.`,
            );
            return;
          }
          setNotice(
            result.basicPaid
              ? "Account created. Your payment is active and a platform admin must approve your company before you can log in."
              : `Account created. Complete ${result.billingPlan === "pro" ? "Pro" : "Basic"} Plan billing, then a platform admin can approve your company.`,
          );
          return;
        }
      }

      const token = await login(
        email,
        password,
        !isRegister && rememberMe,
        twoFactorPending ? twoFactorCode : "",
      );
      onLogin(token);
    } catch (err) {
      console.error(err);
      if (err.twoFactorRequired) {
        setTwoFactorPending(true);
        setTwoFactorCode("");
        setError(err.message || "Enter your authentication code.");
        return;
      }
      if (err.code === "ACCOUNT_PENDING_APPROVAL" && err.billingCheckoutUrl) {
        setBillingCheckoutUrl(err.billingCheckoutUrl);
        setBillingCheckoutPlan(err.billingPlan === "pro" ? "pro" : "basic");
      }
      setError(err.message || (isRegister ? "Registration failed." : "Login failed."));
    } finally {
      setBusy(false);
    }
  }

  const passwordRules = [
  { label: "At least 8 characters", valid: password.length >= 8 },
  { label: "One uppercase letter", valid: /[A-Z]/.test(password) },
  { label: "One number", valid: /[0-9]/.test(password) },
];

const passwordsMatch =
  confirmPassword.length > 0 && password === confirmPassword;

const passwordsMismatch =
  confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="grid min-h-screen lg:grid-cols-[1fr_2fr]">
        <section className="hidden bg-slate-950 p-10 text-white lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white shadow-sm shadow-blue-950/20">
                <img
                  src={valenLogo}
                  alt={industryConfig.appName}
                  className="h-9 w-9 object-contain"
                />
              </div>
              <div>
                <div className="text-xl font-bold tracking-tight">{industryConfig.appName}</div>
                <div className="text-sm text-slate-400">
                  Close {industryConfig.jobLabelPlural.toLowerCase()}. Bill faster.
                </div>
              </div>
            </div>

            <div className="mt-20 max-w-lg">
              <div className="inline-flex rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-sky-200 ring-1 ring-white/10">
                {industryConfig.appDescription}
              </div>
              <h1 className="mt-6 text-5xl font-bold tracking-tight">
                Keep every {industryConfig.jobLabel.toLowerCase()} moving from dispatch to invoice-ready.
              </h1>
              <p className="mt-5 text-base leading-7 text-slate-300">
                {industryConfig.loginSummary}
              </p>
            </div>
          </div>

        </section>

        <main className="flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-[2rem] border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/70">
            <div className="mb-8 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white shadow-sm shadow-slate-300/70">
                <img
                  src={valenLogo}
                  alt={industryConfig.appName}
                  className="h-10 w-10 object-contain"
                />
              </div>

              <h2 className="mt-5 text-3xl font-bold tracking-tight text-slate-950">
                {isRegister ? "Create account" : "Welcome"}
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                {isRegister
                  ? isInviteRegister
                    ? "Create your account from this invite."
                    : `Create your ${industryConfig.appName} account.`
                  : `Log in to your ${industryConfig.appName} workspace.`}
              </p>
            </div>

            <div className="mb-5 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                  setNotice("");
                  setBillingCheckoutUrl("");
                  setBillingCheckoutPlan("basic");
                  setTwoFactorPending(false);
                  setTwoFactorCode("");
                }}
                className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
                  !isRegister
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Login
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError("");
                  setNotice("");
                  setBillingCheckoutUrl("");
                  setBillingCheckoutPlan("basic");
                  setTwoFactorPending(false);
                  setTwoFactorCode("");
                }}
                className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
                  isRegister
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {message && !isRegister && (
                <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                  {message}
                </div>
              )}

              {notice && !isRegister && (
                <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                  {notice}
                </div>
              )}

              {isRegister && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        First Name
                      </label>
                      <input
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
                        placeholder="First name"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                        Last Name
                      </label>
                      <input
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
                        placeholder="Last name"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </div>
                  </div>

                  {!isInviteRegister && (
                    <>
                      <div>
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                          Company Name
                        </label>
                        <input
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
                          placeholder="Company name"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                        />
                      </div>

                      <div>
                        <div className="mb-1.5 block text-sm font-semibold text-slate-700">
                          Choose Plan
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {planOptions.map((plan) => {
                            const selected = billingPlan === plan.key;
                            return (
                              <button
                                key={plan.key}
                                type="button"
                                onClick={() => setBillingPlan(plan.key)}
                                className={`rounded-2xl border px-4 py-3 text-left transition ${
                                  selected
                                    ? "border-blue-300 bg-blue-50 text-blue-950 ring-4 ring-blue-100"
                                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-200 hover:bg-white"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-sm font-bold">{plan.name}</span>
                                  <span className="text-xs font-bold text-blue-700">
                                    {plan.price}
                                  </span>
                                </div>
                                <div className="mt-1 text-xs font-medium text-slate-500">
                                  {plan.description}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Email
                </label>
                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Password
                </label>

                <input
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
                  placeholder="Enter your password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {isRegister && (
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Confirm Password
                  </label>

                  <input
                    className={`w-full rounded-2xl border px-4 py-3 text-base outline-none transition focus:bg-white focus:ring-4 sm:text-sm ${
                      passwordsMatch
                        ? "border-emerald-400 bg-emerald-50 focus:border-emerald-500 focus:ring-emerald-100"
                        : passwordsMismatch
                        ? "border-red-400 bg-red-50 focus:border-red-500 focus:ring-red-100"
                        : "border-slate-200 bg-slate-50 focus:border-blue-400 focus:ring-blue-50"
                    }`}
                    placeholder="Re-enter your password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                  
                  {isRegister && confirmPassword.length > 0 && (
                    <div
                      className={`text-xs font-medium mt-1 ${
                        passwordsMatch ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {passwordsMatch ? "✓ Passwords match" : "Passwords do not match"}
                    </div>
                  )}

                </div>
              )}

              {!isRegister && (
                <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  Remember me
                </label>
              )}

              {!isRegister && twoFactorPending && (
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Authentication Code
                  </label>
                  <input
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base tracking-[0.35em] outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:text-sm"
                    placeholder="000000"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </div>
              )}

              {isRegister && (
                <div className="mt-2 space-y-1">
                  {passwordRules.map((rule) => (
                    <div
                      key={rule.label}
                      className={`text-xs font-medium ${
                        rule.valid ? "text-emerald-600" : "text-slate-400"
                      }`}
                    >
                      {rule.valid ? "✓" : "○"} {rule.label}
                    </div>
                  ))}
                </div>
              )}

              {error && (
                <div className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {error}
                </div>
              )}

              {billingCheckoutUrl && !isRegister && (
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = billingCheckoutUrl;
                  }}
                  className="w-full rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm font-bold text-blue-700 shadow-sm shadow-blue-200/40 ring-1 ring-blue-100 transition hover:bg-blue-100"
                >
                  Complete {billingCheckoutPlan === "pro" ? "Pro" : "Basic"} Plan Billing
                </button>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-2xl bg-slate-950 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
              >
                {busy ? "Working..." : isRegister ? "Create Account" : "Login"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode(isRegister ? "login" : "register");
                  setError("");
                  setNotice("");
                  setBillingCheckoutUrl("");
                  setBillingCheckoutPlan("basic");
                  setTwoFactorPending(false);
                  setTwoFactorCode("");
                }}
                className="w-full text-sm font-semibold text-slate-500 hover:text-slate-950"
              >
                {isRegister
                  ? "Already have an account? Log in"
                  : "Need an account? Create one"}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-center gap-4 text-xs font-semibold text-slate-500">
              <a href="/privacy" className="hover:text-slate-950">
                Privacy Policy
              </a>
              <span aria-hidden="true">|</span>
              <a href="/eula" className="hover:text-slate-950">
                EULA
              </a>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
