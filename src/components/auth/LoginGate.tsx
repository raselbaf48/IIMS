import React, { useEffect, useRef, useState } from 'react';
import {
  Shield,
  AlertCircle,
  Eye,
  EyeOff,
  LogIn,
  Check,
  CheckCircle2,
  Send,
  ArrowLeft,
  X,
  Trash2,
  UserPlus,
  Users,
  History,
  ClipboardCheck,
  ChevronDown,
  Download,
  Monitor,
  Smartphone,
} from 'lucide-react';
import { bafLogoSrc } from '../../assets/bafLogo';
import { getNativeBridge, isNativeApp, isWailsApp } from '../../utils/download';
import {
  MASTER_ID,
  MASTER_NAME,
  RegisteredUser,
  LoginRecord,
  CurrentUser,
  CURRENT_USER_KEY,
  loadUsers,
  addPendingUser,
  approveUser,
  rejectUser,
  deleteUser,
  setUserRole,
  findUser,
  recordLogin,
  loadLogins,
  clearLogins,
  verifyMasterPin,
  changeMasterPin,
} from '../../utils/userStore';

type GateView = 'login' | 'register' | 'masterLogin' | 'masterPanel' | 'success';
type PanelTab = 'approvals' | 'cloudUsers' | 'users' | 'history' | 'masterPin';

// Rank & Trade lists — same as the Office Management app.
const RANKS = ['MWO', 'SWO', 'WO', 'Sgt', 'Cpl', 'LAC', 'AC-1', 'AC-2'];

const TRADES = [
  'Afr Fitt',
  'Eng Fitt',
  'E&I Fitt',
  'Radio Fitt',
  'Armt Fitt',
  'GS',
  'Log Asst',
  'Sec Asst (GD)',
  'Sec Asst (Accts)',
  'Admin Asst',
  'ATCA',
  'Cy Asst',
  'IT Asst',
];

const CUSTOM_TRADE_VALUE = '__CUSTOM__';
const CUSTOM_TRADES_KEY = 'iims_custom_trades_v1';

const loadCustomTrades = (): string[] => {
  try {
    const raw = localStorage.getItem(CUSTOM_TRADES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === 'string')
      : [];
  } catch {
    return [];
  }
};

const saveCustomTrade = (name: string): string[] => {
  const existing = loadCustomTrades();
  if (existing.some((t) => t.toLowerCase() === name.toLowerCase())) return existing;
  const next = [...existing, name];
  try {
    localStorage.setItem(CUSTOM_TRADES_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable — the in-memory list still updates for this session
  }
  return next;
};

// ---------------------------------------------------------------------------
// Floating-label field: the label starts inside the box and animates up onto
// the top border line when the field is focused or has content.
// ---------------------------------------------------------------------------

interface FloatingFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  autoComplete?: string;
  numeric?: boolean;
  maxLength?: number;
  list?: string;
  datalistOptions?: string[];
  rightSlot?: React.ReactNode;
}

const FloatingField: React.FC<FloatingFieldProps> = ({
  id,
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  autoComplete,
  numeric = false,
  maxLength,
  list,
  datalistOptions,
  rightSlot,
}) => {
  const [focused, setFocused] = useState(false);
  const floated = focused || value.length > 0;

  return (
    <div className="relative">
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        list={list}
        maxLength={maxLength}
        placeholder=" "
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) =>
          onChange(numeric ? e.target.value.replace(/[^\d]/g, '') : e.target.value)
        }
        className={`w-full bg-slate-900 border rounded-xl px-3.5 py-3 text-sm text-white outline-none transition ${
          rightSlot ? 'pr-11' : ''
        } ${
          focused
            ? 'border-emerald-500/60 ring-2 ring-emerald-500/30'
            : 'border-slate-800'
        }`}
      />
      {datalistOptions && list && (
        <datalist id={list}>
          {datalistOptions.map((opt) => (
            <option key={opt} value={opt} />
          ))}
        </datalist>
      )}
      <label
        htmlFor={id}
        className={`absolute pointer-events-none transition-all duration-150 ${
          floated
            ? 'top-0 -translate-y-1/2 left-3 px-1 text-[10px] font-bold uppercase tracking-wider bg-[#0d1526] ' +
              (focused ? 'text-emerald-300' : 'text-slate-400')
            : 'top-1/2 -translate-y-1/2 left-3.5 text-sm text-slate-500'
        }`}
      >
        {label}
      </label>
      {rightSlot}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Floating-label select: same box styling as FloatingField, but the label
// stays floated on the top border at all times (a select always has a value
// area, so the inside-label state does not apply).
// ---------------------------------------------------------------------------

interface FloatingSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}

const FloatingSelect: React.FC<FloatingSelectProps> = ({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = 'Select',
}) => {
  const [focused, setFocused] = useState(false);

  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full appearance-none bg-slate-900 border rounded-xl px-3.5 py-3 pr-10 text-sm outline-none transition ${
          value ? 'text-white' : 'text-slate-500'
        } ${
          focused
            ? 'border-emerald-500/60 ring-2 ring-emerald-500/30'
            : 'border-slate-800'
        }`}
      >
        <option value="" disabled className="bg-slate-900 text-slate-400">
          {placeholder}
        </option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-slate-900 text-white">
            {opt.label}
          </option>
        ))}
      </select>
      <label
        htmlFor={id}
        className={`absolute pointer-events-none top-0 -translate-y-1/2 left-3 px-1 text-[10px] font-bold uppercase tracking-wider bg-[#0d1526] ${
          focused ? 'text-emerald-300' : 'text-slate-400'
        }`}
      >
        {label}
      </label>
      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
    </div>
  );
};

const EyeToggle: React.FC<{ show: boolean; onToggle: () => void }> = ({ show, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={show ? 'Hide PIN' : 'Show PIN'}
    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-200 transition"
  >
    {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
  </button>
);

const ErrorBox: React.FC<{ message: string }> = ({ message }) => (
  <div className="flex items-start gap-2 text-left bg-red-950/70 border border-red-800 rounded-xl px-3 py-2.5">
    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-px" />
    <p className="text-xs text-red-200">{message}</p>
  </div>
);

const formatDateTime = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDate = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
};

// ---------------------------------------------------------------------------
// Account resolution
// ---------------------------------------------------------------------------

type ResolvedAccount =
  | { kind: 'master'; bdNo: string; name: string; pin: string }
  | { kind: 'user'; bdNo: string; name: string; rank: string; pin: string }
  | { kind: 'pending'; bdNo: string; name: string; pin: string };

const resolveAccount = (id: string): ResolvedAccount | null => {
  if (id === MASTER_ID) {
    return { kind: 'master', bdNo: MASTER_ID, name: MASTER_NAME, pin: '' };
  }
  const user = findUser(id);
  if (!user) return null;
  if (user.status === 'pending') {
    return { kind: 'pending', bdNo: user.bdNo, name: user.name, pin: user.pin };
  }
  return { kind: 'user', bdNo: user.bdNo, name: user.name, rank: user.rank, pin: user.pin };
};

const pinMatches = (account: ResolvedAccount, pin: string): boolean =>
  account.kind === 'master' ? verifyMasterPin(pin) : account.pin === pin;

// ---------------------------------------------------------------------------
// LoginGate
// ---------------------------------------------------------------------------

interface LoginGateProps {
  onAuthenticated: () => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({ onAuthenticated }) => {
  const [view, setView] = useState<GateView>('login');

  // Smart app-install block: Android visitors get the APK button, desktop
  // visitors get the real Windows .exe program, iPhone visitors get the
  // Add-to-Home-Screen hint. Shown in a browser tab AND inside the
  // installed PWA; hidden only inside the native Android app / Windows
  // app, and when the Android app is already installed on the device.
  const [appInstalled, setAppInstalled] = useState(false);
  const [downloadHint, setDownloadHint] = useState('');
  useEffect(() => {
    const nav = navigator as unknown as {
      getInstalledRelatedApps?: () => Promise<Array<{ id?: string }>>;
    };
    if (typeof nav.getInstalledRelatedApps !== 'function') return;
    void nav
      .getInstalledRelatedApps()
      .then((apps) => {
        if (apps?.some((a) => a.id === 'baf.iims.app')) {
          setAppInstalled(true);
        }
      })
      .catch(() => {});
  }, []);
  const downloadPlatform: 'android' | 'ios' | 'desktop' =
    typeof navigator === 'undefined'
      ? 'desktop'
      : /Android/i.test(navigator.userAgent || '')
        ? 'android'
        : /iPhone|iPad|iPod/i.test(navigator.userAgent || '')
          ? 'ios'
          : 'desktop';
  // NOTE: do not hide this in the installed PWA (standalone display mode)
  // — the Install button must show there too, unless the Android app is
  // already installed (appInstalled above, which also applies in PWA).
  // isNativeApp() uses the native bridge / Capacitor.isNativePlatform()
  // only — never `'Capacitor' in window`, which would be true on plain
  // web if @capacitor/core were ever imported and hide the button.
  //
  // Fallback: getInstalledRelatedApps can silently fail (old cached
  // manifest in an installed PWA, non-Chrome browser), leaving the button
  // visible even though the app is installed. So tapping Install also
  // records a flag in this browser/PWA's localStorage and hides the
  // button immediately and on every later open here.
  const [installTapped, setInstallTapped] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return false;
      // Cookie backup: localStorage alone did not stick on every device
      // (PWA storage can be cleared / partitioned), so check both.
      const cookieHit = document.cookie
        .split(';')
        .some(
          (c) => c.trim() === `iims-install-tapped=${downloadPlatform}`,
        );
      return (
        cookieHit ||
        window.localStorage.getItem('iims-install-tapped') ===
          downloadPlatform
      );
    } catch {
      return false;
    }
  });
  const markInstallTapped = () => {
    try {
      window.localStorage.setItem('iims-install-tapped', downloadPlatform);
    } catch {
      // storage unavailable — cookie below may still stick
    }
    try {
      document.cookie =
        `iims-install-tapped=${downloadPlatform}; ` +
        `max-age=${60 * 60 * 24 * 365}; path=/; SameSite=Lax`;
    } catch {
      // cookies unavailable — still hide for this session
    }
    setInstallTapped(true);
  };
  const showDownloadBlock =
    typeof window !== 'undefined' &&
    !isNativeApp() &&
    !isWailsApp() &&
    !appInstalled &&
    !installTapped;
  // The manual "Already installed?" hide link is ONLY for the installed
  // PWA, where auto-detection can fail. In a normal browser tab
  // auto-detection works, so the link must not show there.
  const isStandalonePwa =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as Record<string, unknown>).standalone === true);

  // Version label: inside the Android app it shows the installed app's
  // version (from the native bridge); on the web it shows the latest
  // published version from /app-version.json.
  const [appVersionLabel, setAppVersionLabel] = useState('v1.0');
  useEffect(() => {
    const bridge = getNativeBridge();
    try {
      const name = bridge?.getVersionName?.();
      if (name) {
        setAppVersionLabel(`App Version ${name}`);
        return;
      }
    } catch {
      // fall through to the published version
    }
    void fetch(`/app-version.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((info: { versionName?: string } | null) => {
        if (info?.versionName) setAppVersionLabel(`Version ${info.versionName}`);
      })
      .catch(() => {});
  }, []);

  // Login form
  const [userId, setUserId] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [progress, setProgress] = useState(0);
  const autoFiredRef = useRef<string>('');
  const logoClicksRef = useRef<number[]>([]);

  // Register form
  const [regBdNo, setRegBdNo] = useState('');
  const [regRank, setRegRank] = useState('');
  const [regName, setRegName] = useState('');
  const [regTrade, setRegTrade] = useState('');
  const [regCustomTrade, setRegCustomTrade] = useState('');
  const [customTrades, setCustomTrades] = useState<string[]>(() => loadCustomTrades());
  const [regUnit, setRegUnit] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regPin, setRegPin] = useState('');
  const [showRegPin, setShowRegPin] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSubmitted, setRegSubmitted] = useState(false);

  // Master login form
  const [masterId, setMasterId] = useState(MASTER_ID);
  const [masterPin, setMasterPin] = useState('');
  const [showMasterPin, setShowMasterPin] = useState(false);
  const [masterError, setMasterError] = useState('');

  // Master panel
  const [panelTab, setPanelTab] = useState<PanelTab>('approvals');
  const [panelUsers, setPanelUsers] = useState<RegisteredUser[]>([]);
  const [panelLogins, setPanelLogins] = useState<LoginRecord[]>([]);

  // Master PIN change form (Master Panel -> Master PIN tab)
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinNew, setPinNew] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinChangeError, setPinChangeError] = useState('');
  const [pinChangeDone, setPinChangeDone] = useState(false);

  const isMasterTyped = userId.trim() === MASTER_ID;

  const refreshPanel = () => {
    setPanelUsers(loadUsers());
    setPanelLogins(loadLogins());
  };

  useEffect(() => {
    if (view === 'masterPanel') refreshPanel();
  }, [view]);

  // ----- success animation -----
  useEffect(() => {
    if (view !== 'success') return;
    setProgress(0);
    const raf = window.requestAnimationFrame(() => setProgress(100));
    const t = window.setTimeout(() => onAuthenticated(), 650);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [view, onAuthenticated]);

  const startSuccess = (account: ResolvedAccount) => {
    recordLogin({
      bdNo: account.bdNo,
      name: account.name,
      at: new Date().toISOString(),
      success: true,
    });
    const current: CurrentUser = {
      bdNo: account.bdNo,
      name: account.name,
      rank: account.kind === 'user' ? account.rank : undefined,
    };
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(current));
    setLoginError('');
    setView('success');
  };

  // ----- auto-login: fire once when typed credentials exactly match -----
  useEffect(() => {
    if (view !== 'login') return;
    const id = userId.trim();
    if (!id || !pin) return;
    const account = resolveAccount(id);
    if (!account || account.kind === 'pending' || !pinMatches(account, pin)) return;
    const key = `${id}:${pin}`;
    if (autoFiredRef.current === key) return;
    const t = window.setTimeout(() => {
      autoFiredRef.current = key;
      startSuccess(account);
    }, 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, pin, view]);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = userId.trim();
    if (!id || !/^\d+$/.test(id)) {
      setLoginError('Please enter a valid User ID.');
      return;
    }
    if (!pin) {
      setLoginError('Please enter your PIN.');
      return;
    }
    const account = resolveAccount(id);
    if (account && account.kind === 'pending') {
      setLoginError('Your registration is pending Master approval.');
      return;
    }
    if (!account || !pinMatches(account, pin)) {
      setLoginError('Invalid User ID or PIN. Please try again.');
      return;
    }
    startSuccess(account);
  };

  // ----- secret logo clicks -> master panel login -----
  const handleLogoClick = () => {
    const now = Date.now();
    logoClicksRef.current = [...logoClicksRef.current.filter((t) => now - t <= 2500), now];
    if (logoClicksRef.current.length >= 5) {
      logoClicksRef.current = [];
      setMasterError('');
      setMasterId(MASTER_ID);
      setMasterPin('');
      setView('masterLogin');
    }
  };

  // ----- registration -----
  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const bdNo = regBdNo.trim();
    const rank = regRank.trim();
    const name = regName.trim();
    const isCustomTrade = regTrade === CUSTOM_TRADE_VALUE;
    const trade = isCustomTrade ? regCustomTrade.trim() : regTrade.trim();
    const unit = regUnit.trim();
    const mobile = regMobile.trim();

    if (!bdNo || !rank || !name || !trade || !unit || !mobile || !regPin) {
      setRegError('Please fill in all fields.');
      return;
    }
    if (!/^\d{6}$/.test(bdNo)) {
      setRegError('BD Number must be 6 digits.');
      return;
    }
    if (bdNo === MASTER_ID) {
      setRegError('This BD No is reserved. Please use your own BD No.');
      return;
    }
    if (findUser(bdNo)) {
      setRegError('This BD No is already registered.');
      return;
    }
    if (!/^01\d{9}$/.test(mobile)) {
      setRegError('Mobile Number must be 11 digits starting with 01.');
      return;
    }
    if (regPin.length < 4) {
      setRegError('PIN must be at least 4 digits.');
      return;
    }

    addPendingUser({ bdNo, rank, name, trade, unit, mobile, pin: regPin });
    if (isCustomTrade) {
      setCustomTrades(saveCustomTrade(trade));
    }
    setRegError('');
    setRegSubmitted(true);
    setRegBdNo('');
    setRegRank('');
    setRegName('');
    setRegTrade('');
    setRegCustomTrade('');
    setRegUnit('');
    setRegMobile('');
    setRegPin('');
  };

  // ----- master panel login -----
  const handleMasterLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (masterId.trim() === MASTER_ID && verifyMasterPin(masterPin)) {
      setMasterError('');
      setPanelTab('approvals');
      setView('masterPanel');
    } else {
      setMasterError('Invalid Master User ID or PIN.');
    }
  };

  const handleMasterPinChange = (e: React.FormEvent) => {
    e.preventDefault();
    setPinChangeDone(false);
    if (!/^\d{4,}$/.test(pinNew)) {
      setPinChangeError('New PIN must be at least 4 digits.');
      return;
    }
    if (pinNew !== pinConfirm) {
      setPinChangeError('New PIN and Confirm PIN do not match.');
      return;
    }
    if (!changeMasterPin(pinCurrent, pinNew)) {
      setPinChangeError('Current PIN is incorrect.');
      return;
    }
    setPinChangeError('');
    setPinCurrent('');
    setPinNew('');
    setPinConfirm('');
    setPinChangeDone(true);
  };

  const cardWidth =
    view === 'masterPanel'
      ? 'max-w-[560px]'
      : view === 'register'
        ? 'max-w-[420px]'
        : 'max-w-[360px]';

  const pendingUsers = panelUsers.filter((u) => u.status === 'pending');
  const approvedUsers = panelUsers.filter((u) => u.status === 'approved');

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#070b14] p-4 relative overflow-hidden">
      {/* Decorative glow blobs */}
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 w-96 h-96 rounded-full bg-sky-500/10 blur-3xl" />

      <div className={`w-full ${cardWidth} relative transition-all`}>
        <div className="bg-[#0d1526]/95 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-5 sm:p-7 shadow-2xl text-center max-h-[92vh] overflow-y-auto">
          {/* ================= LOGIN ================= */}
          {(view === 'login' || view === 'success') && (
            <>
              <img
                src={bafLogoSrc}
                alt="Bangladesh Air Force"
                onClick={handleLogoClick}
                className="h-24 w-auto mx-auto cursor-pointer select-none"
                title="Bangladesh Air Force"
              />

              <div className="mt-4 flex justify-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                  <Shield className="w-3 h-3" />
                  {isMasterTyped ? 'Master Owner Portal' : 'User Login Portal'}
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-black uppercase tracking-wide text-white">
                IIMS
              </h1>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Individual Item Management System
              </p>

              {view === 'success' ? (
                <div className="mt-6">
                  <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/30">
                    <Check className="w-7 h-7 text-slate-950 stroke-[3]" />
                  </div>
                  <div className="mt-3 flex justify-center">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                      Access Granted
                    </span>
                  </div>
                  <div className="mt-4 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-[600ms] ease-out"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  {loginError && (
                    <div className="mt-4">
                      <ErrorBox message={loginError} />
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="mt-6 space-y-5 text-left">
                    <FloatingField
                      id="iims-user-id"
                      label="User ID"
                      value={userId}
                      onChange={(v) => {
                        setUserId(v);
                        if (loginError) setLoginError('');
                      }}
                      inputMode="numeric"
                      autoComplete="username"
                      numeric
                    />

                    <FloatingField
                      id="iims-pin"
                      label="PIN"
                      value={pin}
                      onChange={(v) => {
                        setPin(v);
                        if (loginError) setLoginError('');
                      }}
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      autoComplete="current-password"
                      numeric
                      rightSlot={<EyeToggle show={showPin} onToggle={() => setShowPin((v) => !v)} />}
                    />

                    <button
                      type="submit"
                      className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-xl py-3 text-sm shadow-lg shadow-emerald-500/20 active:scale-[0.98] transition"
                    >
                      <LogIn className="w-4 h-4 stroke-[2.5]" />
                      Login
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => {
                      setRegError('');
                      setRegSubmitted(false);
                      setView('register');
                    }}
                    className="mt-5 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-emerald-300 transition"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    New member? <span className="font-bold text-emerald-400">Register here</span>
                  </button>
                </>
              )}
            </>
          )}

          {/* ================= REGISTER ================= */}
          {view === 'register' && (
            <div className="text-left">
              <button
                type="button"
                onClick={() => setView('login')}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-emerald-300 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Login
              </button>

              <div className="mt-4 flex justify-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                  <UserPlus className="w-3 h-3" />
                  New Member Registration
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-black uppercase tracking-wide text-white text-center">
                Register
              </h1>
              <p className="mt-0.5 text-[11px] text-slate-400 text-center">
                Submit your details for Master approval
              </p>

              {regSubmitted && (
                <div className="mt-4 flex items-start gap-2 bg-emerald-950/70 border border-emerald-800 rounded-xl px-3 py-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-px" />
                  <p className="text-xs text-emerald-200">
                    Registration submitted. You can log in after Master approval.
                  </p>
                </div>
              )}

              {regError && (
                <div className="mt-4">
                  <ErrorBox message={regError} />
                </div>
              )}

              <form onSubmit={handleRegisterSubmit} className="mt-6 space-y-5">
                <FloatingField
                  id="reg-bd-no"
                  label="BD No"
                  value={regBdNo}
                  onChange={(v) => {
                    setRegBdNo(v);
                    if (regError) setRegError('');
                  }}
                  inputMode="numeric"
                  numeric
                  maxLength={6}
                />
                <FloatingSelect
                  id="reg-rank"
                  label="Rank"
                  value={regRank}
                  onChange={(v) => {
                    setRegRank(v);
                    if (regError) setRegError('');
                  }}
                  placeholder="Select Rank"
                  options={RANKS.map((r) => ({ value: r, label: r }))}
                />
                <FloatingField
                  id="reg-name"
                  label="Name"
                  value={regName}
                  onChange={(v) => {
                    setRegName(v);
                    if (regError) setRegError('');
                  }}
                  autoComplete="name"
                />
                <FloatingSelect
                  id="reg-trade"
                  label="Trade"
                  value={regTrade}
                  onChange={(v) => {
                    setRegTrade(v);
                    if (regError) setRegError('');
                  }}
                  placeholder="Select Trade"
                  options={[
                    ...TRADES.map((t) => ({ value: t, label: t })),
                    ...customTrades
                      .filter(
                        (t) => !TRADES.some((b) => b.toLowerCase() === t.toLowerCase()),
                      )
                      .map((t) => ({ value: t, label: t })),
                    { value: CUSTOM_TRADE_VALUE, label: 'Custom' },
                  ]}
                />
                {regTrade === CUSTOM_TRADE_VALUE && (
                  <FloatingField
                    id="reg-custom-trade"
                    label="Custom Trade Name"
                    value={regCustomTrade}
                    onChange={(v) => {
                      setRegCustomTrade(v);
                      if (regError) setRegError('');
                    }}
                  />
                )}
                <FloatingField
                  id="reg-unit"
                  label="Unit"
                  value={regUnit}
                  onChange={(v) => {
                    setRegUnit(v);
                    if (regError) setRegError('');
                  }}
                />
                <FloatingField
                  id="reg-mobile"
                  label="Mobile Number"
                  value={regMobile}
                  onChange={(v) => {
                    setRegMobile(v);
                    if (regError) setRegError('');
                  }}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                />
                <FloatingField
                  id="reg-pin"
                  label="PIN (4+ digits)"
                  value={regPin}
                  onChange={(v) => {
                    setRegPin(v);
                    if (regError) setRegError('');
                  }}
                  type={showRegPin ? 'text' : 'password'}
                  inputMode="numeric"
                  numeric
                  rightSlot={
                    <EyeToggle show={showRegPin} onToggle={() => setShowRegPin((v) => !v)} />
                  }
                />

                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-xl py-3 text-sm shadow-lg shadow-emerald-500/20 active:scale-[0.98] transition"
                >
                  <Send className="w-4 h-4 stroke-[2.5]" />
                  Submit for Approval
                </button>
              </form>

              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => setView('login')}
                  className="text-xs text-slate-400 hover:text-emerald-300 transition"
                >
                  Already registered? <span className="font-bold text-emerald-400">Back to Login</span>
                </button>
              </div>
            </div>
          )}

          {/* ================= MASTER LOGIN ================= */}
          {view === 'masterLogin' && (
            <div className="text-left">
              <button
                type="button"
                onClick={() => setView('login')}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-emerald-300 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Login
              </button>

              <img
                src={bafLogoSrc}
                alt="Bangladesh Air Force"
                className="h-20 w-auto mx-auto mt-2"
              />

              <div className="mt-4 flex justify-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                  <Shield className="w-3 h-3" />
                  Master Control Panel
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-black uppercase tracking-wide text-white text-center">
                IIMS
              </h1>
              <p className="mt-0.5 text-[11px] text-slate-400 text-center">
                Master access only
              </p>

              {masterError && (
                <div className="mt-4">
                  <ErrorBox message={masterError} />
                </div>
              )}

              <form onSubmit={handleMasterLoginSubmit} className="mt-6 space-y-5">
                <FloatingField
                  id="master-user-id"
                  label="User ID"
                  value={masterId}
                  onChange={(v) => {
                    setMasterId(v);
                    if (masterError) setMasterError('');
                  }}
                  inputMode="numeric"
                  numeric
                />
                <FloatingField
                  id="master-pin"
                  label="PIN"
                  value={masterPin}
                  onChange={(v) => {
                    setMasterPin(v);
                    if (masterError) setMasterError('');
                  }}
                  type={showMasterPin ? 'text' : 'password'}
                  inputMode="numeric"
                  numeric
                  rightSlot={
                    <EyeToggle show={showMasterPin} onToggle={() => setShowMasterPin((v) => !v)} />
                  }
                />
                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-xl py-3 text-sm shadow-lg shadow-emerald-500/20 active:scale-[0.98] transition"
                >
                  <LogIn className="w-4 h-4 stroke-[2.5]" />
                  Enter Panel
                </button>
              </form>
            </div>
          )}

          {/* ================= MASTER PANEL ================= */}
          {view === 'masterPanel' && (
            <div className="text-left">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <img src={bafLogoSrc} alt="Bangladesh Air Force" className="h-10 w-auto" />
                  <div>
                    <h2 className="text-base font-black uppercase tracking-wide text-white leading-tight">
                      Master Control Panel
                    </h2>
                    <p className="text-[10px] text-slate-400">
                      {MASTER_NAME} • {MASTER_ID}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setView('login')}
                  aria-label="Close panel"
                  className="p-2 rounded-lg bg-slate-800/80 hover:bg-red-500/15 text-slate-300 hover:text-red-300 border border-slate-700/60 hover:border-red-500/40 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Cloud Admin — same section as the other apps' Master
                  Control Panel. IIMS has no cloud backend yet, so this
                  shows a clear not-connected state (no fake data);
                  Approvals / users below work on this device only. */}
              <div className="mt-4 p-3 rounded-xl bg-slate-900 border border-amber-500/30 text-left">
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Shield className="w-3.5 h-3.5" />
                  Cloud Admin — Not Connected
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  IIMS has no cloud backend yet, so Cloud Admin sign-in is
                  not available. Approvals, Cloud Users and Login History
                  below work on this device/browser only.
                </p>
              </div>

              {/* Tabs */}
              <div className="mt-5 grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
                {(
                  [
                    { key: 'approvals', label: 'Approvals', icon: ClipboardCheck, badge: pendingUsers.length },
                    { key: 'cloudUsers', label: 'Cloud Users', icon: Users, badge: 0 },
                    { key: 'users', label: 'User Management', icon: UserPlus, badge: 0 },
                    { key: 'history', label: 'Login History', icon: History, badge: 0 },
                    { key: 'masterPin', label: 'Master PIN', icon: Shield, badge: 0 },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setPanelTab(tab.key)}
                    className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-bold transition ${
                      panelTab === tab.key
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <tab.icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.label.split(' ')[0]}</span>
                    {tab.badge > 0 && (
                      <span className="px-1.5 py-px rounded-full bg-red-500 text-white text-[9px] font-black">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-2.5">
                {/* ---- Approvals tab ---- */}
                {panelTab === 'approvals' && (
                  <>
                    {pendingUsers.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        No pending registration requests.
                      </p>
                    ) : (
                      pendingUsers.map((u) => (
                        <div
                          key={u.bdNo}
                          className="p-3 rounded-xl bg-slate-900 border border-slate-800"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-white truncate">
                                {u.rank} {u.name}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                BD No: <span className="font-mono text-slate-300">{u.bdNo}</span> •{' '}
                                {u.trade} • {u.unit}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                Mobile: {u.mobile} • Submitted: {formatDate(u.createdAt)}
                              </p>
                            </div>
                          </div>
                          <div className="mt-2.5 flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                approveUser(u.bdNo);
                                refreshPanel();
                              }}
                              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                approveUser(u.bdNo, 'admin');
                                refreshPanel();
                              }}
                              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-bold transition"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              Make Admin
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                rejectUser(u.bdNo);
                                refreshPanel();
                              }}
                              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold transition"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </>
                )}

                {/* ---- Cloud Users tab ---- */}
                {panelTab === 'cloudUsers' && (
                  <>
                    <p className="text-xs font-bold text-slate-300">
                      Approved users: {approvedUsers.length + 1} (this device
                      only — cloud not connected)
                    </p>
                    <div className="p-3 rounded-xl bg-slate-900 border border-emerald-500/30 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {MASTER_NAME} — {MASTER_ID}
                        </p>
                        <p className="text-[11px] text-emerald-400">Master account</p>
                      </div>
                      <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                    </div>
                    {approvedUsers.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">
                        No registered users approved yet.
                      </p>
                    ) : (
                      approvedUsers.map((u) => (
                        <div
                          key={u.bdNo}
                          className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">
                              {u.rank} {u.name}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              BD No: <span className="font-mono text-slate-300">{u.bdNo}</span> •{' '}
                              {u.trade} • {u.unit}
                            </p>
                            <p className="text-[11px] text-slate-400">
                            Mobile: {u.mobile} • Role:{' '}
                            <span className={u.role === 'admin' ? 'text-sky-300 font-bold' : 'text-slate-300'}>
                              {u.role === 'admin' ? 'Admin' : 'Member'}
                            </span>
                          </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setUserRole(u.bdNo, u.role === 'admin' ? 'member' : 'admin');
                                refreshPanel();
                              }}
                              className="px-2 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-bold transition"
                            >
                              {u.role === 'admin' ? 'Make Member' : 'Make Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteUser(u.bdNo);
                                refreshPanel();
                              }}
                              aria-label={`Remove access for ${u.bdNo}`}
                              title="Remove access"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/15 border border-transparent hover:border-red-500/40 transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </>
                )}

                {/* ---- User Management tab ---- */}
                {panelTab === 'users' && (
                  <>
                    <p className="text-xs font-bold text-slate-300">
                      All registered users: {panelUsers.length} (this device
                      only)
                    </p>
                    {panelUsers.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        No registered users yet.
                      </p>
                    ) : (
                      panelUsers.map((u) => (
                        <div
                          key={u.bdNo}
                          className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">
                              {u.rank} {u.name}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              BD No: <span className="font-mono text-slate-300">{u.bdNo}</span> •{' '}
                              {u.trade} • {u.unit}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Mobile: {u.mobile} •{' '}
                              <span className={u.status === 'approved' ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
                                {u.status === 'approved' ? 'Approved' : 'Pending'}
                              </span>
                              {u.role === 'admin' ? ' • Admin' : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              deleteUser(u.bdNo);
                              refreshPanel();
                            }}
                            aria-label={`Delete user ${u.bdNo}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/15 border border-transparent hover:border-red-500/40 transition shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </>
                )}

                {/* ---- Login history tab ---- */}
                {panelTab === 'history' && (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-300">
                        Recent logins: {panelLogins.length}
                      </p>
                      {panelLogins.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            clearLogins();
                            refreshPanel();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/40 text-red-300 text-[11px] font-bold transition"
                        >
                          Clear History
                        </button>
                      )}
                    </div>
                    {panelLogins.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        No login history yet.
                      </p>
                    ) : (
                      [...panelLogins].reverse().map((rec, idx) => (
                        <div
                          key={`${rec.at}-${idx}`}
                          className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{rec.name}</p>
                            <p className="text-[11px] text-slate-400">
                              BD No: <span className="font-mono text-slate-300">{rec.bdNo}</span>
                            </p>
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {formatDateTime(rec.at)}
                          </span>
                        </div>
                      ))
                    )}
                  </>
                )}

                {/* ---- Master PIN tab ---- */}
                {panelTab === 'masterPin' && (
                  <form onSubmit={handleMasterPinChange} className="space-y-4 pt-1">
                    <p className="text-xs text-slate-400">
                      Master User ID: <span className="font-mono font-bold text-slate-200">{MASTER_ID}</span>
                      {' '}— set the Master PIN here. It is saved on this
                      device/browser only, so set the same PIN on each device
                      you use.
                    </p>
                    {pinChangeError && <ErrorBox message={pinChangeError} />}
                    {pinChangeDone && (
                      <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                        <CheckCircle2 className="w-4 h-4" />
                        Master PIN changed. Use the new PIN from now on.
                      </p>
                    )}
                    <FloatingField
                      id="master-pin-current"
                      label="Current PIN"
                      value={pinCurrent}
                      onChange={(v) => { setPinCurrent(v); setPinChangeDone(false); }}
                      type="password"
                      inputMode="numeric"
                      numeric
                    />
                    <FloatingField
                      id="master-pin-new"
                      label="New PIN"
                      value={pinNew}
                      onChange={(v) => { setPinNew(v); setPinChangeDone(false); }}
                      type="password"
                      inputMode="numeric"
                      numeric
                    />
                    <FloatingField
                      id="master-pin-confirm"
                      label="Confirm New PIN"
                      value={pinConfirm}
                      onChange={(v) => { setPinConfirm(v); setPinChangeDone(false); }}
                      type="password"
                      inputMode="numeric"
                      numeric
                    />
                    <button
                      type="submit"
                      className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold rounded-xl py-3 text-sm shadow-lg shadow-emerald-500/20 active:scale-[0.98] transition"
                    >
                      <Shield className="w-4 h-4 stroke-[2.5]" />
                      Change Master PIN
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Smart app install: the button matches the visitor's device —
            Android gets the APK, desktop gets the PC app install, iPhone
            gets the Home Screen hint. Hidden inside the app itself. */}
        {showDownloadBlock ? (
          <div className="mt-6 pt-5 border-t border-slate-800/80">
            {downloadPlatform === 'android' ? (
              <a
                href="/IIMS.apk"
                download
                onClick={markInstallTapped}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 border border-emerald-500/35 hover:bg-emerald-500/10 text-emerald-300 font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-colors"
              >
                <Smartphone className="w-4 h-4" />
                <span>Install Android App</span>
                <Download className="w-4 h-4" />
              </a>
            ) : downloadPlatform === 'ios' ? (
              <button
                type="button"
                onClick={() =>
                  setDownloadHint(
                    'In Safari, tap the Share button, then "Add to Home Screen" — IIMS will appear on your phone like an app.',
                  )
                }
                className="w-full py-3 px-4 rounded-xl bg-slate-900 border border-emerald-500/35 hover:bg-emerald-500/10 text-emerald-300 font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Install iPhone App</span>
                <Download className="w-4 h-4" />
              </button>
            ) : (
              <a
                href="/IIMS-Setup.exe"
                download
                onClick={markInstallTapped}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 border border-emerald-500/35 hover:bg-emerald-500/10 text-emerald-300 font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-colors"
              >
                <Monitor className="w-4 h-4" />
                <span>Install PC App</span>
                <Download className="w-4 h-4" />
              </a>
            )}
            <p className="mt-2 text-center text-[11px] text-slate-500">
              {downloadHint ||
                (downloadPlatform === 'desktop'
                  ? 'Tap Install — the setup will download. When it finishes, open the downloaded setup to install IIMS with a desktop shortcut. Same account, your own private workspace.'
                  : downloadPlatform === 'android'
                    ? 'Tap Install — the app will download. When it finishes, tap the download notification to install it. Same account, your own private workspace.'
                    : 'Tap Install, then follow the steps to add IIMS to your Home Screen — same account, your own private workspace.')}
            </p>
            {isStandalonePwa ? (
              <button
                type="button"
                onClick={markInstallTapped}
                className="mt-1.5 w-full text-center text-[11px] text-slate-500 underline underline-offset-2 hover:text-slate-300 transition-colors cursor-pointer"
              >
                Already installed the app? Tap to hide this option
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Footer */}
        <p className="mt-4 text-center text-[10px] text-slate-500 tracking-wide">
          Bangladesh Air Force
        </p>
        <p className="mt-1 text-center text-[10px] tracking-widest text-slate-600 uppercase">
          {appVersionLabel}
        </p>
      </div>
    </div>
  );
};
