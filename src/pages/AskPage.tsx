import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../types';

interface AskPageProps {
  onNavigate: (path: string) => void;
}

const VOICE_CODES: Record<string, string> = {
  English: 'en-UG',
  Swahili: 'sw-KE',
  Luganda: 'en-UG',
  Runyankole: 'en-UG',
  Acholi: 'en-UG',
  Lusoga: 'en-UG',
};

const LANGUAGES = ['English', 'Luganda', 'Runyankole', 'Acholi', 'Lusoga', 'Swahili'];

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
    <div className="text">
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
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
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
  const [language, setLanguage] = useState<string>(() => {
    try {
      return sessionStorage.getItem('hakiChatLanguage') || 'English';
    } catch {
      return 'English';
    }
  });
  const [question, setQuestion] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognizerRef = useRef<any>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem('hakiChatMessages', JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    try {
      sessionStorage.setItem('hakiChatLanguage', language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    window.scrollTo(0, document.body.scrollHeight);
  }, [messages, loading]);

  useEffect(() => {
    boxRef.current?.focus();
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
      setError(`Microphone problem: ${event.error}. Please allow the microphone and try again.`);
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

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const handleNewChat = () => {
    if (window.speechSynthesis?.speaking) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    setMessages([]);
    setQuestion('');
    setSelectedFile(null);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    try {
      sessionStorage.removeItem('hakiChatMessages');
    } catch {
      // ignore
    }
    boxRef.current?.focus();
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const toggleMic = () => {
    const recognizer = recognizerRef.current;
    if (!recognizer) return;
    setError('');
    if (listening) {
      recognizer.stop();
    } else {
      recognizer.lang = VOICE_CODES[language] || 'en-UG';
      recognizer.start();
    }
  };

  const submitQuestion = async () => {
    const trimmed = question.trim();
    if (!trimmed && !selectedFile) return;
    if (loading) return;

    setError('');
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      text: trimmed || (selectedFile ? `Attached document: ${selectedFile.name}` : ''),
      fileName: selectedFile?.name,
    };

    const prevMessages = [...messages];
    setMessages([...prevMessages, userMsg]);
    setQuestion('');
    const fileToSend = selectedFile;
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('question', trimmed);
      formData.append('language', language);
      formData.append('history', JSON.stringify(prevMessages));
      if (fileToSend) {
        formData.append('document', fileToSend);
      }

      const res = await fetch('/api/ask', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        setError(data.error || 'Could not get an answer right now. Please try again.');
        return;
      }

      const botMsg: ChatMessage = {
        id: `${Date.now()}-b`,
        role: 'bot',
        text: data.answer,
      };
      setMessages((curr) => [...curr, botMsg]);
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitQuestion();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (question.trim() !== '' || selectedFile !== null) {
        void submitQuestion();
      }
    }
  };

  const copyAnswer = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => {
        setCopiedId((curr) => (curr === msg.id ? null : curr));
      }, 1500);
    } catch {
      // ignore clipboard errors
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
    speech.lang = VOICE_CODES[language] || 'en-UG';
    speech.onend = () => setSpeakingId(null);
    speech.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(speech);
  };

  const saveAsPdf = (msgIndex: number) => {
    const botMsg = messages[msgIndex];
    if (!botMsg) return;
    let questionText = '';
    if (msgIndex > 0 && messages[msgIndex - 1].role === 'user') {
      questionText = messages[msgIndex - 1].text;
    }
    const cleanedParagraphs = botMsg.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p && !/general information, not legal advice\.?/i.test(p));

    const answerHtml = cleanedParagraphs
      .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
      .join('');

    const today = new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const docHtml =
      '<!DOCTYPE html><html><head><meta charset="utf-8"><title>HakiConnect - Legal information</title>' +
      '<style>' +
      'body{font-family:"Arial Narrow",Arial,sans-serif;color:#1E1A24;margin:40px;line-height:1.55;font-size:13pt;}' +
      '.top{border-bottom:3px solid #5B2A86;padding-bottom:10px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:flex-end;}' +
      '.brand{color:#5B2A86;font-size:26pt;font-weight:bold;margin:0;}' +
      '.tag{color:#5B2A86;font-size:12pt;margin:0;}' +
      '.date{font-size:11pt;color:#4A4453;}' +
      'h2{color:#5B2A86;font-size:15pt;margin:22px 0 8px;}' +
      '.question{background:#F3EEF9;border-radius:8px;padding:10px 14px;}' +
      '.foot{margin-top:30px;border-top:1px solid #E4D9F2;padding-top:10px;font-size:10.5pt;color:#4A4453;}' +
      '</style></head><body>' +
      `<div class="top"><div><p class="brand">HakiConnect</p><p class="tag">Justice closer to home</p></div><div class="date">${escapeHtml(today)}</div></div>` +
      (questionText ? `<h2>Your question</h2><div class="question">${escapeHtml(questionText)}</div>` : '') +
      `<h2>HakiConnect answer</h2><div class="answer">${answerHtml}</div>` +
      '<div class="foot">This is general information, not legal advice. For help, visit your Local Council (LC) court, the police, a legal aid provider or a lawyer.</div>' +
      '</body></html>';

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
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
        setTimeout(() => {
          iframe.remove();
        }, 1500);
      }
    };
  };

  return (
    <div className="page-ask">
      <header>
        <h1>
          <a href="/" onClick={(e) => handleNav(e, '/')}>
            HAKICONNECT
          </a>
        </h1>
        <div className="head-right">
          <a href="/" onClick={(e) => handleNav(e, '/')}>
            Home
          </a>
          <button type="button" className="newchat" onClick={handleNewChat}>
            + New chat
          </button>
        </div>
      </header>

      <main>
        <div className="chat" id="chat">
          {messages.length === 0 && !loading && (
            <div className="welcome">
              <h2>Justice closer to home</h2>
              <p>
                Ask me any legal question in your own words. You can ask follow-up questions too.
              </p>
            </div>
          )}

          {messages.map((msg, idx) =>
            msg.role === 'user' ? (
              <div className="row user" key={msg.id}>
                <div className="bubble">
                  <div className="who">You</div>
                  <div>{msg.text}</div>
                  {msg.fileName && (
                    <div style={{ fontSize: '14px', opacity: 0.9, marginTop: '4px' }}>
                      📎 {msg.fileName}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="row bot" key={msg.id}>
                <div className="bubble">
                  <div className="who">HakiConnect</div>
                  <FormattedAnswer text={msg.text} />
                  <button type="button" className="copy" onClick={() => void copyAnswer(msg)}>
                    {copiedId === msg.id ? 'Copied!' : 'Copy'}
                  </button>
                  <button type="button" className="copy" onClick={() => speakAnswer(msg)}>
                    {speakingId === msg.id ? '⏹ Stop' : '🔊 Listen'}
                  </button>
                  <button type="button" className="copy" onClick={() => saveAsPdf(idx)}>
                    📄 Save PDF
                  </button>
                </div>
              </div>
            )
          )}

          {loading && (
            <div className="row bot typing" id="typing">
              <div className="bubble">
                HakiConnect is typing
                <span className="dots">
                  <span>.</span>
                  <span>.</span>
                  <span>.</span>
                </span>
              </div>
            </div>
          )}
        </div>
      </main>

      <div className="composer">
        <form id="chatform" onSubmit={handleFormSubmit}>
          <div className="lang">
            <label htmlFor="language">Language:</label>
            <select
              id="language"
              name="language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
          <div className="box">
            <label className="mic" htmlFor="document" title="Attach a document">
              📎
            </label>
            <input
              ref={fileInputRef}
              type="file"
              id="document"
              name="document"
              accept=".pdf,.jpg,.jpeg,.png,.txt"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setSelectedFile(f);
              }}
            />
            <textarea
              ref={boxRef}
              id="question"
              name="question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={listening ? 'Listening... speak now' : 'Ask a question…...'}
            />
            {speechSupported && (
              <button
                type="button"
                className={`mic ${listening ? 'listening' : ''}`}
                id="micbtn"
                title="Speak your question"
                onClick={toggleMic}
              >
                {listening ? '⏹' : '🎤'}
              </button>
            )}
            <button type="submit" className="send" id="sendbtn" disabled={loading}>
              {loading ? 'Sending...' : 'Send'}
            </button>
          </div>
          {selectedFile && (
            <div className="filechip" id="filechip">
              <span id="filename">📎 {selectedFile.name}</span>{' '}
              <button type="button" className="removefile" id="removefile" onClick={handleRemoveFile}>
                ✕
              </button>
            </div>
          )}
          {error && <div className="errorbox">{error}</div>}
          <div className="hint">
            Press Enter to send, Shift + Enter for a new line. General information, not legal
            advice.
          </div>
          <div className="privacy">
            🔒 Privacy: documents you attach are sent to Google's AI to be read. Do not upload ID
            numbers, bank details or very private information you do not want shared.
          </div>
        </form>
      </div>
    </div>
  );
}
