import type { LanguageCode } from '../types/zora';

export interface Translations {
  onlineTagline: string;
  nav: {
    chat: string;
    newChat: string;
    recents: string;
    settings: string;
    searchChats: string;
    noChats: string;
  };
  chat: {
    newChat: string;
    placeholder: string;
    analyzeCode: string;
    analyzeCodePlaceholder: string;
    analyzeCodeActiveHint: string;
    thinking: string;
    holdToSpeak: string;
    translateSpeech: string;
    voiceCall: string;
    preview: string;
    send: string;
    attachFile: string;
    camera: string;
    listen: string;
    copy: string;
    copied: string;
    regenerate: string;
    sources: string;
    thinkingProcess: string;
    dropFilesHere: string;
    emptyTitle: string;
    emptySubtitle: string;
    transformingFile: string;
    callTurnBadge: string;
  };
  voice: {
    listening: string;
    mute: string;
    unmute: string;
    endCall: string;
    textMode: string;
    connecting: string;
    speakPrompt: string;
    typeInstead: string;
    jumpToLatest: string;
    transcriptEmpty: string;
  };
  settings: {
    title: string;
    subtitle: string;
    accountPlan: string;
    aiPersonality: string;
    voiceAssistantMode: string;
    languageAccents: string;
    securityHistory: string;
    theme: string;
    dark: string;
    light: string;
    system: string;
    fontSize: string;
    memoryToggle: string;
    systemPromptLabel: string;
    whisperLabel: string;
    ttsLabel: string;
    voiceLabel: string;
    voiceSpeedLabel: string;
    micTranslationLabel: string;
    signInGoogle: string;
    signOut: string;
    exportData: string;
    clearData: string;
    saved: string;
  };
}

const en: Translations = {
  onlineTagline: 'Online · Ready to help in every language',
  nav: {
    chat: 'Chat',
    newChat: 'New Chat',
    recents: 'Recents',
    settings: 'Settings',
    searchChats: 'Search recents...',
    noChats: 'No conversations yet',
  },
  chat: {
    newChat: 'New Chat',
    placeholder: 'Ask ZORA in any language — write, explain, analyze code, or attach a file...',
    analyzeCode: 'Analyze Code',
    analyzeCodePlaceholder: 'Paste or type code in any language to find bugs, line numbers & fixes...',
    analyzeCodeActiveHint: 'Analyze Code active — paste or type your code and press Send',
    thinking: 'Deep Think',
    holdToSpeak: 'Speak / Dictate',
    translateSpeech: 'Translate Speech',
    voiceCall: 'Voice Call',
    preview: 'Preview',
    send: 'Send',
    attachFile: 'Attach files',
    camera: 'Camera',
    listen: 'Listen',
    copy: 'Copy',
    copied: 'Copied',
    regenerate: 'Regenerate',
    sources: 'Sources',
    thinkingProcess: 'Thinking process',
    dropFilesHere: 'Drop images, videos, audio, PDFs, or code here',
    emptyTitle: 'Hello, I am ZORA',
    emptySubtitle:
      'Ask anything in any language — write and explain, analyze & fix code in any language, work with attached files, or start a live voice call.',
    transformingFile: 'Processing & editing file...',
    callTurnBadge: 'Voice Call',
  },
  voice: {
    listening: 'ZORA Voice Call',
    mute: 'Mute',
    unmute: 'Unmute',
    endCall: 'End Call',
    textMode: 'Text Mode',
    connecting: 'Connecting voice call...',
    speakPrompt: 'Speak naturally in any language — interrupt anytime.',
    typeInstead: 'Or type in call...',
    jumpToLatest: 'Jump to latest',
    transcriptEmpty: 'Live transcript will appear here as you and ZORA speak.',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Personalize ZORA across chat, microphone dictation, and voice calls.',
    accountPlan: 'Account & Plan',
    aiPersonality: 'ZORA Personality & Instructions',
    voiceAssistantMode: 'Voice, Call & Microphone',
    languageAccents: 'Language, Direction & Theme',
    securityHistory: 'Privacy & Data',
    theme: 'Theme',
    dark: 'Dark',
    light: 'Light',
    system: 'System',
    fontSize: 'Text Size',
    memoryToggle: 'Context Memory',
    systemPromptLabel: 'Custom Instructions',
    whisperLabel: 'Instant Speech Recognition',
    ttsLabel: 'Spoken Audio Replies',
    voiceLabel: 'ZORA Voice',
    voiceSpeedLabel: 'Voice Speed',
    micTranslationLabel: 'Mic Real-Time Translation',
    signInGoogle: 'Continue with Google',
    signOut: 'Sign Out',
    exportData: 'Export All Data',
    clearData: 'Clear Local History',
    saved: 'Saved',
  },
};

const ar: Translations = {
  onlineTagline: 'متصل · جاهز لمساعدتك بكل اللغات',
  nav: {
    chat: 'الدردشة',
    newChat: 'محادثة جديدة',
    recents: 'الأخيرة',
    settings: 'الإعدادات',
    searchChats: 'ابحث في المحادثات...',
    noChats: 'لا توجد محادثات بعد',
  },
  chat: {
    newChat: 'محادثة جديدة',
    placeholder: 'اسأل ZORA بأي لغة — اكتب، اشرح، حلّل كود، أو أرفق ملف...',
    analyzeCode: 'تحليل الكود',
    analyzeCodePlaceholder: 'الصق أو اكتب الكود بأي لغة لاكتشاف الأخطاء وأرقام السطور والتصحيح...',
    analyzeCodeActiveHint: 'وضع تحليل الكود مفعّل — الصق أو اكتب الكود واضغط إرسال',
    thinking: 'تفكير عميق',
    holdToSpeak: 'تحدث الآن',
    translateSpeech: 'ترجمة الكلام',
    voiceCall: 'مكالمة صوتية',
    preview: 'المعاينة',
    send: 'إرسال',
    attachFile: 'إرفاق ملفات',
    camera: 'الكاميرا',
    listen: 'استماع',
    copy: 'نسخ',
    copied: 'تم النسخ',
    regenerate: 'إعادة التوليد',
    sources: 'المصادر',
    thinkingProcess: 'مسار التفكير',
    dropFilesHere: 'أفلت الصور أو الفيديو أو الصوت أو PDF هنا',
    emptyTitle: 'أهلاً، أنا ZORA',
    emptySubtitle:
      'اسألني بأي لغة أو لهجة — كتابة وشرح، تحليل وتصحيح الأكواد بأي لغة، التعامل مع الملفات المرفقة، أو بدء مكالمة صوتية مباشرة.',
    transformingFile: 'جاري تعديل الملف...',
    callTurnBadge: 'مكالمة صوتية',
  },
  voice: {
    listening: 'مكالمة ZORA الصوتية',
    mute: 'كتم',
    unmute: 'إلغاء الكتم',
    endCall: 'إنهاء المكالمة',
    textMode: 'الوضع النصي',
    connecting: 'جاري بدء المكالمة...',
    speakPrompt: 'تحدث بأي لغة أو لهجة بحرية — يمكنك المقاطعة في أي لحظة.',
    typeInstead: 'أو اكتب داخل المكالمة...',
    jumpToLatest: 'الانتقال للأحدث',
    transcriptEmpty: 'سيظهر نص المكالمة المباشر هنا أثناء الحديث.',
  },
  settings: {
    title: 'الإعدادات',
    subtitle: 'تخصيص تجربة ZORA في الدردشة والميكروفون والمكالمات الصوتية.',
    accountPlan: 'الحساب والخطة',
    aiPersonality: 'شخصية ZORA والتعليمات',
    voiceAssistantMode: 'الصوت والمكالمات والميكروفون',
    languageAccents: 'اللغة والاتجاه والمظهر',
    securityHistory: 'الخصوصية والبيانات',
    theme: 'المظهر',
    dark: 'داكن',
    light: 'فاتح',
    system: 'النظام',
    fontSize: 'حجم الخط',
    memoryToggle: 'ذاكرة السياق',
    systemPromptLabel: 'تعليمات مخصصة دائمة',
    whisperLabel: 'التعرف الفوري على الكلام',
    ttsLabel: 'الردود الصوتية',
    voiceLabel: 'صوت ZORA',
    voiceSpeedLabel: 'سرعة الصوت',
    micTranslationLabel: 'الترجمة الفورية للميكروفون',
    signInGoogle: 'تسجيل الدخول عبر Google',
    signOut: 'تسجيل الخروج',
    exportData: 'تصدير البيانات',
    clearData: 'مسح السجل المحلي',
    saved: 'تم الحفظ',
  },
};

export function getTranslations(lang: LanguageCode): Translations {
  if (lang === 'ar') return ar;
  if (lang === 'auto' && typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('ar')) {
    return ar;
  }
  return en;
}
