import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  BookOpen,
  Copy,
  FileText,
  HeartHandshake,
  Mic,
  Paperclip,
  Plus,
  Scale,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { POLICE_BOND_VS_COURT_BAIL } from '../data/legalCorpus';
import { syncGuidanceToFirestore } from '../firebase';
import type { AskLanguage, ChatMessage, SavedGuidanceItem } from '../types';

interface AskPageProps {
  onNavigate: (path: string) => void;
}

const VOICE_CODES: Record<string, string> = {
  English: 'en-UG',
  Kiswahili: 'sw-KE',
  Luganda: 'en-UG',
  Runyankole: 'en-UG',
  Acholi: 'en-UG',
  Lusoga: 'en-UG',
};

const ASK_LANGUAGES: AskLanguage[] = [
  'English',
  'Luganda',
  'Kiswahili',
  'Runyankole',
  'Acholi',
  'Lusoga',
];

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAnswer({ text }: { text: string }) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[#1E1A24]">
      {paragraphs.map((para, idx) => {
        const lines = para.split('\n');
        return (
          <p key={idx}>
            {lines.map((line, lineIdx) => (
              <React.Fragment key={lineIdx}>
                {renderInlineBold(line)}
                {lineIdx < lines.length - 1 && <br />}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function AskPage({ onNavigate }: AskPageProps) {
  const { user, language: appLanguage, t } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const resume = sessionStorage.getItem('hakiResumeConversation');
      if (resume) {
        sessionStorage.removeItem('hakiResumeConversation');
        const parsed = JSON.parse(resume) as { messages?: ChatMessage[] };
        if (Array.isArray(parsed.messages)) return parsed.messages;
      }
      const saved = sessionStorage.getItem('hakiChatMessages');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [conversationId, setConversationId] = useState<string>(() => crypto.randomUUID());
  const [askLang, setAskLang] = useState<AskLanguage>(appLanguage);
  const [question, setQuestion] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [showArrestGuideCard, setShowArrestGuideCard] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognizerRef = useRef<any>(null);

  useEffect(() => {
    setAskLang(appLanguage);
  }, [appLanguage]);

  useEffect(() => {
    try {
      sessionStorage.setItem('hakiChatMessages', JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendPrompt = async (promptText: string, fileArg: File | null = null) => {
    const trimmed = promptText.trim();
    if (!trimmed && !fileArg) return;
    if (loading) return;

    setError('');
    if (/arrest|detain|bail|police bond/i.test(trimmed)) {
      setShowArrestGuideCard(true);
    }

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      text: trimmed || (fileArg ? `Attached document: ${fileArg.name}` : ''),
      fileName: fileArg?.name,
    };

    const prevMessages = [...messages];
    setMessages([...prevMessages, userMsg]);
    setQuestion('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('question', trimmed);
      formData.append('language', askLang);
      formData.append('conversationId', conversationId);
      formData.append('history', JSON.stringify(prevMessages));
      if (fileArg) formData.append('document', fileArg);

      const res = await fetch('/api/ask', { method: 'POST', body: formData });
      const data = (await res.json()) as {
        answer?: string;
        citations?: ChatMessage['citations'];
        crisisAlert?: boolean;
        conversationId?: string;
        error?: string;
      };
      if (!res.ok || !data.answer) {
        setError(data.error || 'Could not get an answer right now. Please try again.');
        return;
      }
      if (data.conversationId) setConversationId(data.conversationId);

      const botMsg: ChatMessage = {
        id: `${Date.now()}-b`,
        role: 'bot',
        text: data.answer,
        citations: data.citations,
        crisisAlert: data.crisisAlert,
      };
      setMessages((curr) => [...curr, botMsg]);
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem('hakiPendingPrompt');
      const sitId = sessionStorage.getItem('hakiPendingSituationId');
      if (pending) {
        sessionStorage.removeItem('hakiPendingPrompt');
        sessionStorage.removeItem('hakiPendingSituationId');
        if (sitId === 'family_arrested' || sitId === 'i_was_arrested') {
          setShowArrestGuideCard(true);
        }
        void sendPrompt(pending, null);
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechSupported(false);
      return;
    }
    const recognizer = new Recognition();
    recognizer.interimResults = false;
    recognizer.onstart = () => setListening(true);
    recognizer.onend = () => setListening(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognizer.onresult = (event: any) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        setQuestion((prev) => (prev ? `${prev} ${spoken}` : spoken));
        boxRef.current?.focus();
      }
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognizer.onerror = (event: any) => {
      setListening(false);
      setError(`Microphone problem: ${event.error}.`);
    };
    recognizerRef.current = recognizer;

    return () => {
      try {
        recognizer.stop();
      } catch {
        // ignore
      }
      if (window.speechSynthesis?.speaking) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleNewChat = () => {
    if (window.speechSynthesis?.speaking) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    setMessages([]);
    setConversationId(crypto.randomUUID());
    setQuestion('');
    setSelectedFile(null);
    setError('');
    setShowArrestGuideCard(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    try {
      sessionStorage.removeItem('hakiChatMessages');
    } catch {
      // ignore
    }
    boxRef.current?.focus();
  };

  const toggleMic = () => {
    const recognizer = recognizerRef.current;
    if (!recognizer) return;
    setError('');
    if (listening) {
      recognizer.stop();
    } else {
      recognizer.lang = VOICE_CODES[askLang] || 'en-UG';
      recognizer.start();
    }
  };

  const handleSaveGuidance = async (msg: ChatMessage, idx: number) => {
    if (!user) {
      setError('Please sign in to save legal guidance to your personal dashboard.');
      return;
    }
    const prevPrompt = idx > 0 && messages[idx - 1].role === 'user' ? messages[idx - 1].text : 'Legal Guidance';
    const res = await fetch('/api/saved/guidance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: prevPrompt.slice(0, 120),
        topicKey: showArrestGuideCard ? 'arrest_and_bail' : 'general_legal',
        summary: msg.text,
        language: askLang,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { item: SavedGuidanceItem };
      setSavedId(msg.id);
      await syncGuidanceToFirestore(data.item).catch(() => {});
      setTimeout(() => setSavedId((curr) => (curr === msg.id ? null : curr)), 2500);
    }
  };

  const copyAnswer = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((curr) => (curr === msg.id ? null : curr)), 1500);
    } catch {
      // ignore
    }
  };

  const speakAnswer = (msg: ChatMessage) => {
    if (!window.speechSynthesis) return;
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      if (speakingId === msg.id) {
        setSpeakingId(null);
        return;
      }
    }
    const speech = new SpeechSynthesisUtterance(msg.text);
    speech.lang = VOICE_CODES[askLang] || 'en-UG';
    speech.onend = () => setSpeakingId(null);
    speech.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(speech);
  };

  const saveAsPdf = (msgIndex: number) => {
    const botMsg = messages[msgIndex];
    if (!botMsg) return;
    const questionText =
      msgIndex > 0 && messages[msgIndex - 1].role === 'user' ? messages[msgIndex - 1].text : '';
    const cleanedParagraphs = botMsg.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const answerHtml = cleanedParagraphs
      .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
      .join('');
    const today = new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const docHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>HakiConnect - Legal Guidance</title><style>body{font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#1E1A24;margin:40px;line-height:1.55;font-size:12pt;}.top{border-bottom:3px solid #5B2A86;padding-bottom:10px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:flex-end;}.brand{color:#5B2A86;font-size:24pt;font-weight:bold;margin:0;}.question{background:#F3EEF9;border-radius:8px;padding:12px;}.foot{margin-top:30px;border-top:1px solid #E4D9F2;padding-top:10px;font-size:10pt;color:#4A4453;}</style></head><body><div class="top"><div><p class="brand">HakiConnect</p><p>Justice closer to home</p></div><div>${escapeHtml(today)}</div></div>${questionText ? `<h2>Question</h2><div class="question">${escapeHtml(questionText)}</div>` : ''}<h2>Ugandan Legal Guidance (${escapeHtml(askLang)})</h2>${answerHtml}<div class="foot">General legal information grounded in Ugandan law — not formal legal advice from an advocate.</div></body></html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.srcdoc = docHtml;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => iframe.remove(), 1500);
      }
    };
  };

  return (
    <AppShell currentPath="/ask/" onNavigate={onNavigate}>
      <div className="mx-auto max-w-[820px] space-y-4">
        {/* Clean Minimal Chat Surface */}
        <div className="rounded-[28px] bg-white shadow-[0_2px_10px_rgba(30,26,36,0.04)] flex flex-col min-h-[600px] overflow-hidden">
          {/* Calm Top Toolbar */}
          <div className="px-6 py-4 border-b border-[#F3EEF9] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg font-bold text-[#1E1A24]">Legal Assistant</h1>
              <p className="text-xs text-[#6B6475]">
                Grounded in Ugandan Constitution &amp; Acts
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Response language"
                value={askLang}
                onChange={(e) => setAskLang(e.target.value as AskLanguage)}
                className="rounded-full border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-1.5 text-xs font-semibold text-[#1E1A24] outline-none"
              >
                {ASK_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1 rounded-full bg-[#F3EEF9] hover:bg-[#E4D9F2] text-[#5B2A86] px-3.5 py-1.5 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </div>
          </div>

          {/* Arrest & Bail Guard Strip (Shown contextually on arrest queries) */}
          {showArrestGuideCard && (
            <div className="mx-5 mt-4 rounded-2xl bg-[#F3EEF9] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-display font-bold text-xs text-[#5B2A86] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" />
                  48-Hour Rule · Police Bond vs Court Bail
                </div>
                <button
                  type="button"
                  onClick={() => setShowArrestGuideCard(false)}
                  className="text-[#6B6475] hover:text-[#1E1A24] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#4A4453]">
                <div>
                  <strong className="text-[#2E7D4F]">Police Bond:</strong>{' '}
                  {POLICE_BOND_VS_COURT_BAIL.policeBond.cost}
                </div>
                <div>
                  <strong className="text-[#5B2A86]">Court Bail:</strong>{' '}
                  {POLICE_BOND_VS_COURT_BAIL.courtBail.requirements}
                </div>
              </div>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[540px]">
            {messages.length === 0 && !loading && (
              <div className="text-center py-8 px-2 space-y-5">
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl font-bold text-[#1E1A24]">
                    {t.situationsHeading}
                  </h2>
                  <p className="text-xs text-[#6B6475] max-w-md mx-auto">
                    Describe what happened below, or tap a situation to start.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto text-left">
                  {t.situations.slice(0, 6).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => void sendPrompt(s.label, null)}
                      className="rounded-2xl bg-[#FAF8FD] hover:bg-[#F3EEF9] px-4 py-3 text-xs font-semibold text-[#1E1A24] transition-colors cursor-pointer"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, idx) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#5B2A86] text-white px-4 py-3 text-sm">
                    <div>{msg.text}</div>
                    {msg.fileName && (
                      <div className="mt-1.5 text-xs opacity-90 flex items-center gap-1">
                        <Paperclip className="w-3.5 h-3.5" />
                        {msg.fileName}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="space-y-3">
                  <div className="rounded-2xl bg-[#FAF8FD] p-5">
                    {msg.crisisAlert && (
                      <div className="text-xs font-bold text-[#8A1F11] mb-2">
                        Urgent Help: Police 999 / 112 · Sauti 116 · LASPNET 0800 100 155
                      </div>
                    )}
                    <FormattedAnswer text={msg.text} />

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-[#E4D9F2] flex flex-wrap gap-3 text-xs">
                        {msg.citations.map((cit, cIdx) => (
                          <a
                            key={cIdx}
                            href={cit.pdfUrl || cit.officialUrl || '/laws/'}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#5B2A86] hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            {cit.title} ({cit.section})
                          </a>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void copyAnswer(msg)}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-white text-[#4A4453] hover:text-[#5B2A86] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedId === msg.id ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => speakAnswer(msg)}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-white text-[#4A4453] hover:text-[#5B2A86] cursor-pointer"
                      >
                        {speakingId === msg.id ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        {speakingId === msg.id ? 'Stop' : 'Listen'}
                      </button>
                      <button
                        type="button"
                        onClick={() => saveAsPdf(idx)}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-white text-[#4A4453] hover:text-[#5B2A86] cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveGuidance(msg, idx)}
                        className="inline-flex items-center gap-1 text-xs font-bold px-3.5 py-1.5 rounded-full bg-[#5B2A86] text-white cursor-pointer"
                      >
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        {savedId === msg.id ? 'Saved' : 'Save Guidance'}
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}

            {loading && (
              <div className="rounded-2xl bg-[#F3EEF9] px-4 py-3 text-xs font-semibold text-[#5B2A86] inline-block">
                Reviewing Ugandan laws...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(question, selectedFile);
            }}
            className="p-4 sm:p-5 border-t border-[#F3EEF9] bg-white space-y-2"
          >
            {selectedFile && (
              <div className="inline-flex items-center gap-2 rounded-full bg-[#F3EEF9] px-3 py-1 text-xs font-semibold text-[#5B2A86]">
                <Paperclip className="w-3.5 h-3.5" />
                <span>{selectedFile.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {error && (
              <div className="rounded-xl bg-[#FDF1EF] text-[#8A1F11] px-3 py-2 text-xs font-semibold">
                {error}
              </div>
            )}
            <div className="flex items-end gap-2 bg-[#FAF8FD] rounded-2xl p-2 focus-within:ring-2 focus-within:ring-[#5B2A86]/30">
              <label
                htmlFor="askDocUpload"
                title="Attach PDF or image"
                className="w-10 h-10 rounded-xl bg-white text-[#5B2A86] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Paperclip className="w-4 h-4" />
              </label>
              <input
                ref={fileInputRef}
                id="askDocUpload"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.txt"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
              <textarea
                ref={boxRef}
                rows={1}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendPrompt(question, selectedFile);
                  }
                }}
                placeholder={listening ? 'Listening...' : 'Describe your legal question...'}
                className="flex-1 resize-none outline-none text-sm py-2.5 px-1 bg-transparent"
              />
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleMic}
                  title="Voice input"
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
                    listening ? 'bg-[#8A1F11] text-white' : 'bg-white text-[#5B2A86]'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] disabled:opacity-50 text-white px-4 h-10 text-xs font-bold cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </div>

        {/* Minimal Quiet Next-Step Bar Beneath Chat */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('/directory/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B2A86] hover:underline cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5" />
            Find Verified Lawyer / Legal Aid
          </button>
          <span className="text-[#C9B6E4]">&middot;</span>
          <button
            type="button"
            onClick={() => onNavigate('/support/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B2A86] hover:underline cursor-pointer"
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            Family Needs Assessment
          </button>
          <span className="text-[#C9B6E4]">&middot;</span>
          <button
            type="button"
            onClick={() => onNavigate('/laws/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B2A86] hover:underline cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Read Law PDFs
          </button>
        </div>
      </div>
    </AppShell>
  );
}
