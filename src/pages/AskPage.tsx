import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  MapPin,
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
import { POLICE_BOND_VS_COURT_BAIL, UGANDA_DISTRICT_COORDS } from '../data/legalCorpus';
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

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#1E1A24]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#4A4453]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAnswer({ text }: { text: string }) {
  const lines = text.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i++;
      continue;
    }

    if (/^-{3,}$/.test(line) || /^\*{3,}$/.test(line)) {
      nodes.push(<hr key={`hr-${i}`} className="border-[#E4D9F2]/80 my-2" />);
      i++;
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      nodes.push(
        <h3 key={`h-${i}`} className="font-display font-bold text-[15px] text-[#1E1A24] pt-1.5">
          {renderInlineFormatting(headingMatch[1])}
        </h3>
      );
      i++;
      continue;
    }

    if (/^[-•*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-•*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-•*]\s+/, ''));
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="space-y-1.5 pl-4 list-disc marker:text-[#5B2A86]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      nodes.push(
        <ol
          key={`ol-${i}`}
          className="space-y-2 pl-5 list-decimal marker:font-semibold marker:text-[#5B2A86]"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^-{3,}$/.test(lines[i].trim()) &&
      !/^[-•*]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    nodes.push(
      <p key={`p-${i}`}>
        {paraLines.map((pLine, lIdx) => (
          <React.Fragment key={lIdx}>
            {renderInlineFormatting(pLine)}
            {lIdx < paraLines.length - 1 && <br />}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="space-y-2.5 text-[14.5px] leading-[1.68] text-[#2A2433]">{nodes}</div>;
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
  const [conversationId, setConversationId] = useState<string>(() => {
    try {
      const savedId = sessionStorage.getItem('hakiConversationId');
      if (savedId) return savedId;
    } catch {
      // ignore
    }
    return crypto.randomUUID();
  });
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
  const [arrestExpanded, setArrestExpanded] = useState(false);
  const [showAllPrompts, setShowAllPrompts] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognizerRef = useRef<any>(null);

  useEffect(() => {
    setAskLang(appLanguage);
  }, [appLanguage]);

  useEffect(() => {
    if (loading) return;
    try {
      sessionStorage.setItem('hakiChatMessages', JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages, loading]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, loading]);

  const sendPrompt = async (promptText: string, fileArg: File | null = null, allowAutoRetry = true) => {
    const trimmed = promptText.trim();
    if (!trimmed && !fileArg) return;
    if (loading && allowAutoRetry) return;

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
    let retryingSilently = false;

    const handleFailureWithOptionalRetry = async (message: string, canRetry: boolean): Promise<boolean> => {
      if (canRetry && allowAutoRetry && /high demand|503|UNAVAILABLE|temporarily unavailable|network error|try again/i.test(message)) {
        retryingSilently = true;
        setMessages(prevMessages);
        await new Promise((r) => setTimeout(r, 1100));
        await sendPrompt(trimmed, fileArg, false);
        return true;
      }
      setMessages(prevMessages);
      if (trimmed) setQuestion(trimmed);
      if (fileArg) setSelectedFile(fileArg);
      setError(message);
      return false;
    };

    try {
      const formData = new FormData();
      formData.append('question', trimmed);
      formData.append('language', askLang);
      formData.append('conversationId', conversationId);
      // Keep the request compact on long chats; the latest turns carry the useful context.
      const recentHistory = prevMessages.slice(-4).map((message) => ({
        role: message.role,
        text: String(message.text || '').slice(-1800),
        ...(message.fileName ? { fileName: message.fileName } : {}),
      }));
      formData.append('history', JSON.stringify(recentHistory));
      if (user?.district) {
        formData.append('district', user.district);
        const dc = UGANDA_DISTRICT_COORDS[user.district];
        if (dc) {
          formData.append('lat', String(dc.lat));
          formData.append('lng', String(dc.lng));
        }
      }
      if (fileArg) formData.append('document', fileArg);

      const res = await fetch('/api/ask', { method: 'POST', body: formData });
      const contentType = res.headers.get('content-type') || '';

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedText = '';
        let metadata: {
          answer?: string;
          citations?: ChatMessage['citations'];
          mapLinks?: ChatMessage['mapLinks'];
          crisisAlert?: boolean;
          conversationId?: string;
          recommendedProviders?: ChatMessage['recommendedProviders'];
        } = {};
        const botId = `${Date.now()}-b`;
        let streamError = '';

        const upsertStreamingMessage = (text: string) => {
          setMessages((curr) => {
            const existing = curr.findIndex((m) => m.id === botId);
            const next: ChatMessage = {
              id: botId,
              role: 'bot',
              text,
              ...(metadata.citations ? { citations: metadata.citations } : {}),
              ...(metadata.mapLinks ? { mapLinks: metadata.mapLinks } : {}),
              ...(metadata.crisisAlert !== undefined ? { crisisAlert: metadata.crisisAlert } : {}),
              ...(metadata.recommendedProviders ? { recommendedProviders: metadata.recommendedProviders } : {}),
            };
            if (existing < 0) return [...curr, next];
            return curr.map((m, i) => (i === existing ? next : m));
          });
        };

        const processSseBlock = (event: string) => {
          const dataLine = event.split(/\r?\n/).find((line) => line.startsWith('data: '));
          if (!dataLine) return;
          try {
            const payload = JSON.parse(dataLine.slice(6)) as {
              reset?: boolean;
              text?: string;
              answer?: string;
              citations?: ChatMessage['citations'];
              mapLinks?: ChatMessage['mapLinks'];
              crisisAlert?: boolean;
              conversationId?: string;
              recommendedProviders?: ChatMessage['recommendedProviders'];
              error?: string;
            };
            if (payload.reset) {
              streamedText = '';
              setMessages((curr) => curr.filter((m) => m.id !== botId));
              return;
            }
            if (payload.text) {
              streamedText += payload.text;
              upsertStreamingMessage(streamedText);
            }
            if (payload.answer) {
              metadata = payload;
              if (payload.answer !== streamedText) streamedText = payload.answer;
              upsertStreamingMessage(streamedText);
            }
            if (payload.error) streamError = payload.error;
          } catch {
            // Ignore malformed individual events; the server sends a final metadata event.
          }
        };

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) {
              buffer += decoder.decode();
              if (buffer.trim()) {
                for (const event of buffer.split(/\r?\n\r?\n/)) {
                  if (event.trim()) processSseBlock(event);
                }
              }
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split(/\r?\n\r?\n/);
            buffer = events.pop() || '';
            for (const event of events) {
              processSseBlock(event);
            }
          }
        } finally {
          reader.releaseLock();
        }

        if (!res.ok || streamError || !streamedText.trim()) {
          const msg = streamError || 'Could not get an answer right now. Please try again.';
          await handleFailureWithOptionalRetry(msg, !streamedText.trim());
          return;
        }
        if (metadata.conversationId) {
          setConversationId(metadata.conversationId);
          try {
            sessionStorage.setItem('hakiConversationId', metadata.conversationId);
          } catch {
            // ignore
          }
        }
      } else {
        // Backwards-compatible JSON fallback for older deployments or intermediary errors.
        const data = await res.json().catch(() => ({})) as {
          answer?: string;
          citations?: ChatMessage['citations'];
          mapLinks?: ChatMessage['mapLinks'];
          crisisAlert?: boolean;
          conversationId?: string;
          recommendedProviders?: ChatMessage['recommendedProviders'];
          error?: string;
        };
        if (!res.ok || !data.answer) {
          const msg = data.error || 'Could not get an answer right now. Please try again.';
          await handleFailureWithOptionalRetry(msg, res.status >= 500 || res.status === 429);
          return;
        }
        const botMsg: ChatMessage = {
          id: `${Date.now()}-b`,
          role: 'bot',
          text: data.answer,
          citations: data.citations,
          mapLinks: data.mapLinks,
          crisisAlert: data.crisisAlert,
          recommendedProviders: data.recommendedProviders,
        };
        setMessages((curr) => [...curr, botMsg]);
        if (data.conversationId) {
          setConversationId(data.conversationId);
          try {
            sessionStorage.setItem('hakiConversationId', data.conversationId);
          } catch {
            // ignore
          }
        }
      }
    } catch {
      await handleFailureWithOptionalRetry('Network error. Please check your connection and try again.', true);
    } finally {
      if (!retryingSilently) {
        setLoading(false);
      }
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
    setArrestExpanded(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    try {
      sessionStorage.removeItem('hakiChatMessages');
      sessionStorage.removeItem('hakiConversationId');
    } catch {
      // ignore
    }
    boxRef.current?.focus();
  };

  const toggleMic = () => {
    const recognizer = recognizerRef.current;
    if (!recognizer) return;
    setError('');
    try {
      if (listening) {
        recognizer.stop();
      } else {
        recognizer.lang = VOICE_CODES[askLang] || 'en-UG';
        recognizer.start();
      }
    } catch {
      setListening(false);
      setError('Could not access microphone. Please check browser permissions or type your question.');
    }
  };

  const handleSaveGuidance = async (msg: ChatMessage, idx: number) => {
    if (!user) {
      setError('Please sign in to save legal guidance to your personal dashboard.');
      return;
    }
    setError('');
    const prevPrompt = idx > 0 && messages[idx - 1].role === 'user' ? messages[idx - 1].text : 'Legal Guidance';
    try {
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
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setError(errData.error || 'Could not save legal guidance right now.');
        return;
      }
      const data = (await res.json()) as { item: SavedGuidanceItem };
      setSavedId(msg.id);
      await syncGuidanceToFirestore(data.item).catch(() => {});
      setTimeout(() => setSavedId((curr) => (curr === msg.id ? null : curr)), 2500);
    } catch {
      setError('Network error saving legal guidance.');
    }
  };

  const copyAnswer = async (msg: ChatMessage) => {
    setError('');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(msg.text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = msg.text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((curr) => (curr === msg.id ? null : curr)), 1500);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = msg.text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (ok) {
          setCopiedId(msg.id);
          setTimeout(() => setCopiedId((curr) => (curr === msg.id ? null : curr)), 1500);
          return;
        }
      } catch {
        // ignore
      }
      setError('Clipboard copy is blocked in this browser. Select the text to copy manually.');
    }
  };

  const speakAnswer = (msg: ChatMessage) => {
    setError('');
    if (!window.speechSynthesis) {
      setError('Read-aloud speech is not supported in this browser.');
      return;
    }
    try {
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
    } catch {
      setSpeakingId(null);
      setError('Could not start voice playback in this browser.');
    }
  };

  const saveAsPdf = (msgIndex: number) => {
    const botMsg = messages[msgIndex];
    if (!botMsg) return;
    setError('');
    try {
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
        } catch {
          setError('Unable to open browser print dialog.');
        } finally {
          setTimeout(() => iframe.remove(), 1500);
        }
      };
    } catch {
      setError('Could not prepare printable PDF view.');
    }
  };

  const starterSituations = showAllPrompts ? t.situations : t.situations.slice(0, 4);

  const widowLandDisputePrompt = "I’m Sarah, a widow in Kitgum with five children. My late husband left no clear will, and his relatives now claim our family land and threaten eviction. Under Ugandan law, what inheritance and land rights protect us? What should I do and which documents should I keep if they try to evict us? Where can I get affordable legal aid in Kitgum? Cite the relevant laws and practical steps.";

  return (
    <AppShell currentPath="/ask/" onNavigate={onNavigate}>
      <div className="mx-auto max-w-[820px]">
        {/* Calm Unified Legal Assistant Surface */}
        <div className="rounded-2xl bg-white border border-[#E8E7E3] flex flex-col h-[calc(100dvh-13rem)] min-h-[420px] md:h-[calc(100dvh-11rem)] md:min-h-[520px] overflow-hidden">
          {/* Minimal 2-Zone Header */}
          <div className="px-4 sm:px-6 py-3 border-b border-[#EEEDE9] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#1E1A24] truncate">
                Legal Assistant
              </h1>
              <p className="text-xs text-[#6B6475] truncate">
                Ugandan Constitution &amp; Acts
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Response language"
                value={askLang}
                onChange={(e) => setAskLang(e.target.value as AskLanguage)}
                className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-xs font-semibold text-[#1E1A24] outline-none focus:border-[#5B2A86]"
              >
                {ASK_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3EEF9] hover:bg-[#E4D9F2] text-[#5B2A86] px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New chat
                </button>
              )}
            </div>
          </div>

          {/* Collapsible 48-Hour Rule Summary Strip (Shown only on arrest queries) */}
          {showArrestGuideCard && (
            <div className="border-b border-[#E4D9F2]/60 bg-[#FAF8FD] px-5 sm:px-7 py-3">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setArrestExpanded((v) => !v)}
                  className="flex items-center gap-2 text-left text-xs font-bold text-[#5B2A86] cursor-pointer min-w-0"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    48-Hour Rule · Free Police Bond vs Court Bail
                  </span>
                  {arrestExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowArrestGuideCard(false)}
                  aria-label="Dismiss arrest guide"
                  className="text-[#6B6475] hover:text-[#1E1A24] p-1 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {arrestExpanded && (
                <div className="mt-2.5 pt-2.5 border-t border-[#E4D9F2]/70 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#4A4453]">
                  <div>
                    <span className="font-bold text-[#2E7D4F]">Police Bond: </span>
                    {POLICE_BOND_VS_COURT_BAIL.policeBond.cost}
                  </div>
                  <div>
                    <span className="font-bold text-[#5B2A86]">Court Bail: </span>
                    {POLICE_BOND_VS_COURT_BAIL.courtBail.requirements}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Conversation Viewport */}
          <div ref={chatScrollRef} className="min-h-0 flex-1 px-4 sm:px-6 py-5 space-y-5 overflow-y-auto overscroll-contain">
            {messages.length === 0 && !loading && (
              <div className="max-w-xl mx-auto py-6 sm:py-10 space-y-6">
                <div className="text-center space-y-1.5">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1E1A24] text-balance">
                    How can we help Sarah?
                  </h2>
                  <p className="text-xs sm:text-sm text-[#6B6475]">
                    Choose a common situation or ask in your own words below.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {starterSituations.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => void sendPrompt(s.label, null)}
                      className="text-left rounded-xl bg-[#F7F2FA] hover:bg-[#EFE5F5] border border-[#E5D8ED] px-3.5 py-3 transition-colors cursor-pointer"
                    >
                      <div className="text-[11px] font-medium text-[#6B6475]">{s.category}</div>
                      <div className="text-xs sm:text-sm font-semibold text-[#1E1A24] mt-0.5">
                        {s.label}
                      </div>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => void sendPrompt(widowLandDisputePrompt, null)}
                    className="sm:col-span-2 text-left rounded-xl bg-[#F3EEF9] hover:bg-[#E9DDF2] border border-[#DCCAE8] px-3.5 py-3 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] font-medium text-[#5B2A86]">Sarah’s story · Land &amp; succession</div>
                    <div className="text-xs sm:text-sm font-semibold text-[#1E1A24] mt-0.5">
                      Sarah’s family land dispute
                    </div>
                    <div className="text-[11px] text-[#6B6475] mt-1">
                      Kitgum · Five children · Inheritance and eviction concerns
                    </div>
                  </button>
                </div>

                <div className="flex items-center justify-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowAllPrompts((v) => !v)}
                    className="font-semibold text-[#5B2A86] hover:underline cursor-pointer"
                  >
                    {showAllPrompts ? 'Show fewer topics' : 'More topics'}
                  </button>
                  <span className="text-[#C9B6E4]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/laws/')}
                    className="font-semibold text-[#6B6475] hover:text-[#5B2A86] hover:underline cursor-pointer"
                  >
                    Law Library
                  </button>
                  <span className="text-[#C9B6E4]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/directory/')}
                    className="font-semibold text-[#6B6475] hover:text-[#5B2A86] hover:underline cursor-pointer"
                  >
                    Find a Lawyer
                  </button>
                </div>
              </div>
            )}

            {messages.map((msg, idx) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] sm:max-w-[74%] rounded-2xl rounded-br-sm bg-[#5B2A86] text-white px-4 py-3 text-sm leading-relaxed">
                    <div>{msg.text}</div>
                    {msg.fileName && (
                      <div className="mt-1.5 text-xs opacity-90 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{msg.fileName}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="rounded-2xl bg-[#F6F0FA] border border-[#E2D4EB] p-5 sm:p-6 space-y-4">
                  {msg.crisisAlert && (
                    <div className="rounded-xl bg-[#FDF1EF] px-3.5 py-2.5 text-xs font-bold text-[#8A1F11]">
                      Urgent Help: Police 999 / 112 · Sauti 116 · LASPNET +256 393 513733
                    </div>
                  )}

                  <FormattedAnswer text={msg.text} />

                  {msg.recommendedProviders && msg.recommendedProviders.length > 0 && (
                    <section className="rounded-2xl border border-[#DCCAE8] bg-white p-4 space-y-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#32164B]">Legal support matched to this case</h3>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#6B6475]">
                          Based on the legal issue and district mentioned. These are provider recommendations, not confirmation that an advocate has accepted or been assigned to the case. Call first to confirm coverage and availability.
                        </p>
                      </div>
                      <div className="space-y-2.5">
                        {msg.recommendedProviders.map((provider) => (
                          <article key={provider.id} className="rounded-xl bg-[#FAF8FD] border border-[#E9DFF0] p-3 space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[10px] font-bold uppercase tracking-wide text-[#76509B]">
                                  {provider.providerType === 'lawyer' ? 'Advocate' : provider.providerType === 'law_firm' ? 'Law firm' : 'Legal-aid organisation'}
                                  {provider.offersLegalAid ? ' · Legal aid' : ''}
                                </div>
                                <h4 className="text-sm font-bold text-[#211A2B]">{provider.name}</h4>
                                {provider.parentProviderName && (
                                  <p className="text-[11px] text-[#6B6475]">Member of {provider.parentProviderName}</p>
                                )}
                                {provider.contactPerson && (
                                  <p className="text-[11px] text-[#6B6475]">Intake contact: {provider.contactPerson}</p>
                                )}
                              </div>
                              <span className="text-[10px] font-bold text-[#2E7D4F]">Verified profile</span>
                            </div>
                            <p className="text-[11px] text-[#6B6475]">{provider.district} · {provider.town}</p>
                            <p className="text-[11px] font-medium text-[#5B2A86]">{provider.specialties.slice(0, 4).join(' · ')}</p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                              {provider.phone && <a href={`tel:${provider.phone}`} className="font-bold text-[#5B2A86] underline">{provider.phone}</a>}
                              {provider.email && <a href={`mailto:${provider.email}`} className="font-semibold text-[#5B2A86] underline">{provider.email}</a>}
                              {provider.website && <a href={provider.website} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#5B2A86] underline">Website</a>}
                            </div>
                            {provider.referralNotes && (
                              <p className="text-[11px] leading-relaxed text-[#6B6475]">{provider.referralNotes}</p>
                            )}
                            <div className="flex flex-wrap gap-2">
                              {provider.providerType === 'lawyer' && provider.verificationStatus === 'Verified' && provider.canReceivePlatformReferrals && (
                                <button
                                  type="button"
                                  onClick={() => onNavigate('/messages/?recipientType=lawyer&recipientId=' + encodeURIComponent(provider.id))}
                                  className="rounded-full border border-[#5B2A86] px-3.5 py-2 text-[11px] font-bold text-[#5B2A86] cursor-pointer"
                                >
                                  Message lawyer
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onNavigate('/directory/?providerId=' + encodeURIComponent(provider.id))}
                                className="rounded-full bg-[#5B2A86] hover:bg-[#451E68] text-white px-3.5 py-2 text-[11px] font-bold cursor-pointer"
                              >
                                {provider.canReceivePlatformReferrals ? 'Request referral' : 'View contact details'}
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                  {msg.mapLinks && msg.mapLinks.length > 0 && (
                    <div className="pt-3 border-t border-[#E4D9F2]/70 space-y-2">
                      <div className="text-[11px] font-bold text-[#5B2A86] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Google Maps Locations</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {msg.mapLinks.map((ml, mIdx) => (
                          <a
                            key={mIdx}
                            href={ml.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-xl bg-white border border-[#E4D9F2] hover:border-[#5B2A86] px-3 py-2 text-xs transition-colors flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#1E1A24] truncate">{ml.title}</div>
                              {ml.snippets && ml.snippets[0] && (
                                <div className="text-[11px] text-[#6B6475] line-clamp-1 mt-0.5">
                                  {ml.snippets[0]}
                                </div>
                              )}
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-[#5B2A86] shrink-0 mt-0.5" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="pt-3 border-t border-[#E4D9F2]/70 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#6B6475]">
                      {msg.citations.map((cit, cIdx) => {
                        const target = cit.pdfUrl || cit.officialUrl;
                        return target ? (
                          <a
                            key={cIdx}
                            href={target}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold text-[#5B2A86] hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {cit.title} · {cit.section}
                            </span>
                          </a>
                        ) : (
                          <button
                            key={cIdx}
                            type="button"
                            onClick={() => onNavigate('/laws/')}
                            className="inline-flex items-center gap-1.5 font-semibold text-[#5B2A86] hover:underline cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {cit.title} · {cit.section}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#E4D9F2]/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void copyAnswer(msg)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-white text-[#4A4453] hover:text-[#5B2A86] cursor-pointer transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedId === msg.id ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => speakAnswer(msg)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-white text-[#4A4453] hover:text-[#5B2A86] cursor-pointer transition-colors"
                      >
                        {speakingId === msg.id ? (
                          <Square className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        {speakingId === msg.id ? 'Stop' : 'Listen'}
                      </button>
                      <button
                        type="button"
                        onClick={() => saveAsPdf(idx)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-white text-[#4A4453] hover:text-[#5B2A86] cursor-pointer transition-colors"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Print / PDF
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate('/directory/')}
                        className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#6B6475] hover:text-[#5B2A86] px-2 py-1.5 cursor-pointer"
                      >
                        <Scale className="w-3.5 h-3.5" />
                        Lawyers
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/find/')}
                        className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#6B6475] hover:text-[#5B2A86] px-2 py-1.5 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Map
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveGuidance(msg, idx)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white cursor-pointer transition-colors"
                      >
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        {savedId === msg.id ? 'Saved' : 'Save'}
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}

            {loading && (
              <div className="inline-flex items-center gap-2 rounded-2xl bg-[#F3EEF9] px-4 py-3 text-xs font-semibold text-[#5B2A86]">
                <span className="w-2 h-2 rounded-full bg-[#5B2A86] animate-ping" />
                Reviewing Ugandan laws...
              </div>
            )}
          </div>

          {/* Clean Bottom Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(question, selectedFile);
            }}
            className="px-4 sm:px-6 py-3 border-t border-[#EEEDE9] bg-white space-y-2.5"
          >
            {selectedFile && (
              <div className="inline-flex items-center gap-2 rounded-xl bg-[#F3EEF9] px-3 py-1.5 text-xs font-semibold text-[#5B2A86]">
                <Paperclip className="w-3.5 h-3.5" />
                <span className="truncate max-w-[220px]">{selectedFile.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remove attachment"
                  className="cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-[#FDF1EF] text-[#8A1F11] px-3.5 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                {(question.trim() || selectedFile) && !loading && (
                  <button
                    type="button"
                    onClick={() => void sendPrompt(question, selectedFile)}
                    className="rounded-lg bg-[#8A1F11] hover:bg-[#6E180D] text-white px-3 py-1 text-[11px] font-bold cursor-pointer shrink-0 transition-colors"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 bg-[#F7F2FA] border border-[#E5D8ED] rounded-2xl p-1.5 focus-within:border-[#5B2A86] transition-colors">
              <label
                htmlFor="askDocUpload"
                title="Attach PDF or image"
                className="w-10 h-10 rounded-xl hover:bg-white text-[#5B2A86] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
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
                className="flex-1 resize-none outline-none text-sm py-2 px-1 bg-transparent text-[#1E1A24] placeholder:text-[#6B6475]"
              />
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleMic}
                  title="Voice input"
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    listening
                      ? 'bg-[#8A1F11] text-white'
                      : 'hover:bg-white text-[#5B2A86]'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={loading || (!question.trim() && !selectedFile)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] disabled:opacity-45 text-white px-4 h-10 text-xs font-bold cursor-pointer shrink-0 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
