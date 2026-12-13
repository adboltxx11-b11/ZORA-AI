import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Brain,
  ChevronRight,
  Download,
  Globe,
  LogIn,
  LogOut,
  Mic,
  Moon,
  Plus,
  Shield,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type {
  FontSizeOption,
  LanguageCode,
  MemoryItem,
  PersonalityMode,
  ThemeMode,
  UserSettings,
} from '../types/zora';
import type { Translations } from '../i18n/translations';
import { signInWithEmail, signInWithGoogle, signOutUser, signUpWithEmail } from '../firebase';

interface SettingsViewProps {
  user: User | null;
  settings: UserSettings;
  memories: MemoryItem[];
  t: Translations;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onAddMemory: (title: string, content: string) => void;
  onDeleteMemory: (id: string) => void;
  onExportAllData: () => void;
  onClearLocalData: () => void;
}

const LANGUAGE_OPTIONS: Array<{ code: LanguageCode; label: string; dir: 'ltr' | 'rtl' }> = [
  { code: 'auto', label: 'Auto (All Languages)', dir: 'ltr' },
  { code: 'ar', label: 'العربية (RTL)', dir: 'rtl' },
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'es', label: 'Español', dir: 'ltr' },
  { code: 'de', label: 'Deutsch', dir: 'ltr' },
  { code: 'tr', label: 'Türkçe', dir: 'ltr' },
  { code: 'it', label: 'Italiano', dir: 'ltr' },
  { code: 'pt', label: 'Português', dir: 'ltr' },
  { code: 'ru', label: 'Русский', dir: 'ltr' },
  { code: 'zh', label: '中文', dir: 'ltr' },
  { code: 'ja', label: '日本語', dir: 'ltr' },
  { code: 'ko', label: '한국어', dir: 'ltr' },
  { code: 'hi', label: 'हिन्दी', dir: 'ltr' },
];

const MIC_TRANSLATION_OPTIONS = [
  { value: 'off', label: 'Off (Original Speech)' },
  { value: 'English', label: 'English' },
  { value: 'Arabic', label: 'العربية (Arabic)' },
  { value: 'French', label: 'Français (French)' },
  { value: 'Spanish', label: 'Español (Spanish)' },
  { value: 'German', label: 'Deutsch (German)' },
  { value: 'Turkish', label: 'Türkçe (Turkish)' },
  { value: 'Italian', label: 'Italiano (Italian)' },
  { value: 'Portuguese', label: 'Português (Portuguese)' },
];

const VOICE_SPEED_OPTIONS = [
  { value: 0.85, label: '0.85x' },
  { value: 1, label: '1.0x' },
  { value: 1.15, label: '1.15x' },
  { value: 1.3, label: '1.3x' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  memories,
  t,
  onUpdateSettings,
  onAddMemory,
  onDeleteMemory,
  onExportAllData,
  onClearLocalData,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [showDeployGuide, setShowDeployGuide] = useState(false);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (authMode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
      setEmail('');
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-50 dark:bg-[#080B14] p-4 md:p-8 pb-24 md:pb-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">
              ZORA {t.settings.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t.settings.subtitle}
            </p>
          </div>
          <span className="text-xs text-sky-500 font-medium">{t.settings.saved}</span>
        </div>

        {/* 2-Column ZORA Settings Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Account & Plan */}
          <section className="rounded-2xl p-5 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                <UserIcon className="w-4 h-4 text-sky-400" />
                <span>{t.settings.accountPlan}</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500" />
            </div>

            {user ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold">
                      {(user.displayName || user.email || 'Z')[0].toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {user.displayName || 'ZORA User'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                    {!user.emailVerified && (
                      <p className="text-[11px] text-amber-400 mt-0.5">
                        Please verify your email to sync across devices.
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-rose-500/20 hover:text-rose-400 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.settings.signOut}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void handleGoogleLogin()}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white text-xs font-semibold flex items-center justify-center gap-2 hover:brightness-110 transition-all"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{t.settings.signInGoogle}</span>
                </button>

                <form onSubmit={handleEmailAuth} className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>{authMode === 'signin' ? 'Email Sign In' : 'Create Account'}</span>
                    <button
                      type="button"
                      onClick={() => setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
                      className="text-sky-400 hover:underline"
                    >
                      {authMode === 'signin' ? 'Need an account?' : 'Have an account?'}
                    </button>
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (min 6 chars)"
                    className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-700"
                  >
                    {authMode === 'signin' ? 'Sign In with Email' : 'Sign Up & Verify Email'}
                  </button>
                </form>

                {authError && <p className="text-xs text-rose-400">{authError}</p>}
              </div>
            )}
          </section>

          {/* ZORA Personality & Custom Instructions (NO rename option, NO model selection) */}
          <section className="rounded-2xl p-5 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <span>{t.settings.aiPersonality}</span>
              </div>
              <span className="text-xs font-semibold text-sky-400">ZORA</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800">
              {(['neutral', 'creative', 'technical', 'warm'] as PersonalityMode[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onUpdateSettings({ personality: p })}
                  className={`py-2 px-2 rounded-lg text-xs font-medium capitalize transition-colors ${
                    settings.personality === p
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <label htmlFor="system-prompt" className="text-xs text-slate-500 dark:text-slate-400">
                {t.settings.systemPromptLabel}
              </label>
              <textarea
                id="system-prompt"
                rows={4}
                value={settings.systemPrompt}
                onChange={(e) => onUpdateSettings({ systemPrompt: e.target.value })}
                placeholder="Optional persistent instructions for ZORA..."
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </section>

          {/* Voice, Call & Microphone */}
          <section className="rounded-2xl p-5 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                <Mic className="w-4 h-4 text-cyan-400" />
                <span>{t.settings.voiceAssistantMode}</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500" />
            </div>

            <label className="flex items-center justify-between gap-3 py-0.5 cursor-pointer">
              <span className="text-xs text-slate-700 dark:text-slate-300">{t.settings.whisperLabel}</span>
              <input
                type="checkbox"
                checked={settings.whisperRecognition}
                onChange={(e) => onUpdateSettings({ whisperRecognition: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-0.5 cursor-pointer">
              <span className="text-xs text-slate-700 dark:text-slate-300">{t.settings.ttsLabel}</span>
              <input
                type="checkbox"
                checked={settings.ttsEnabled}
                onChange={(e) => onUpdateSettings({ ttsEnabled: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="voice-profile" className="text-xs text-slate-500 dark:text-slate-400">
                  {t.settings.voiceLabel}
                </label>
                <select
                  id="voice-profile"
                  value={settings.voiceName}
                  onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="Zephyr">ZORA Voice — Zephyr (Balanced)</option>
                  <option value="Kore">ZORA Voice — Kore (Warm)</option>
                  <option value="Puck">ZORA Voice — Puck (Bright)</option>
                  <option value="Charon">ZORA Voice — Charon (Deep)</option>
                  <option value="Fenrir">ZORA Voice — Fenrir (Crisp)</option>
                </select>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {t.settings.voiceSpeedLabel}
                </span>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B101D]">
                  {VOICE_SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateSettings({ voiceSpeed: opt.value })}
                      className={`py-1.5 rounded-lg text-[11px] font-medium ${
                        Math.abs((settings.voiceSpeed || 1) - opt.value) < 0.05
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'text-slate-500 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="mic-translation-lang" className="text-xs text-slate-500 dark:text-slate-400">
                {t.settings.micTranslationLabel}
              </label>
              <select
                id="mic-translation-lang"
                value={settings.micTranslationLang || 'off'}
                onChange={(e) => onUpdateSettings({ micTranslationLang: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                {MIC_TRANSLATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Language, Direction & Theme */}
          <section className="rounded-2xl p-5 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                <Globe className="w-4 h-4 text-sky-400" />
                <span>{t.settings.languageAccents}</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500" />
            </div>

            <div className="space-y-1">
              <label htmlFor="interface-language" className="text-xs text-slate-500 dark:text-slate-400">
                All-Language Understanding &amp; Interface
              </label>
              <select
                id="interface-language"
                value={settings.language}
                onChange={(e) => {
                  const chosen = LANGUAGE_OPTIONS.find((l) => l.code === e.target.value);
                  onUpdateSettings({
                    language: e.target.value as LanguageCode,
                    direction: chosen?.dir || 'ltr',
                  });
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LANGUAGE_OPTIONS.slice(0, 4).map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      language: lang.code,
                      direction: lang.dir,
                    })
                  }
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-medium border transition-colors ${
                    settings.language === lang.code
                      ? 'bg-sky-500/20 text-sky-500 dark:text-sky-300 border-sky-400/60'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Layout Direction</span>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B101D]">
                  {(['ltr', 'rtl'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => onUpdateSettings({ direction: dir })}
                      className={`py-1.5 rounded-lg text-xs font-medium uppercase ${
                        settings.direction === dir ? 'bg-sky-500 text-slate-950' : 'text-slate-500'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">{t.settings.fontSize}</span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B101D]">
                  {(['sm', 'md', 'lg'] as FontSizeOption[]).map((fs) => (
                    <button
                      key={fs}
                      type="button"
                      onClick={() => onUpdateSettings({ fontSize: fs })}
                      className={`py-1.5 rounded-lg text-xs font-medium uppercase ${
                        settings.fontSize === fs ? 'bg-sky-500 text-slate-950' : 'text-slate-500'
                      }`}
                    >
                      {fs}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">{t.settings.theme}</span>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: 'dark', label: t.settings.dark, icon: Moon },
                    { id: 'light', label: t.settings.light, icon: Sun },
                    { id: 'system', label: t.settings.system, icon: Globe },
                  ] as Array<{ id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }>
                ).map((th) => {
                  const Icon = th.icon;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => onUpdateSettings({ theme: th.id })}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                        settings.theme === th.id
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{th.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Memory & Privacy / Data Management */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-2xl p-5 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Brain className="w-4 h-4 text-purple-400" />
                <span>{t.settings.memoryToggle}</span>
              </div>
              <input
                type="checkbox"
                aria-label={t.settings.memoryToggle}
                checked={settings.memoryEnabled}
                onChange={(e) => onUpdateSettings({ memoryEnabled: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!memTitle.trim() || !memContent.trim()) return;
                onAddMemory(memTitle.trim(), memContent.trim());
                setMemTitle('');
                setMemContent('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={memTitle}
                onChange={(e) => setMemTitle(e.target.value)}
                placeholder="Title"
                className="w-32 px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-700 text-xs"
              />
              <input
                type="text"
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder="Remember fact or preference..."
                className="flex-1 px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] border border-slate-200 dark:border-slate-700 text-xs"
              />
              <button
                type="submit"
                aria-label="Add Memory Item"
                className="p-2 rounded-xl bg-sky-500 text-slate-950 hover:bg-sky-400"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {memories.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0B101D] text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{m.title}: </span>
                    <span className="text-slate-500 dark:text-slate-400">{m.content}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(m.id)}
                    aria-label={`Remove ${m.title}`}
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl p-5 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>{t.settings.securityHistory}</span>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onExportAllData}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500/15 text-sky-500 dark:text-sky-300 border border-sky-400/30 text-xs font-semibold hover:bg-sky-500/25"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.settings.exportData}</span>
              </button>
              <button
                type="button"
                onClick={onClearLocalData}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30 text-xs font-semibold hover:bg-rose-500/25"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.settings.clearData}</span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowDeployGuide((v) => !v)}
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-sky-400"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Firebase CLI Deployment Commands (firebase init / deploy)</span>
              </button>
              {showDeployGuide && (
                <pre className="mt-2 p-3 rounded-xl bg-slate-950 text-sky-200 font-mono text-[11px] overflow-x-auto leading-relaxed">
{`npm install -g firebase-tools
firebase login
firebase init hosting firestore storage
npm run build
firebase deploy --only firestore:rules,firestore:indexes,storage,hosting`}
                </pre>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
