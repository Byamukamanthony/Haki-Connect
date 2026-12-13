import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BadgeCheck, Building2, CircleUserRound, MessageCircle, RefreshCw, Search, Send, ShieldCheck, Scale } from 'lucide-react';
import AppShell from '../components/AppShell';
import { auth } from '../firebase';
import { useApp } from '../context/AppContext';
import { UGANDA_DISTRICTS } from '../data/legalCorpus';

interface Props { onNavigate: (path: string) => void }
interface Recipient { id: string; recipientType: 'lawyer' | 'community_chairperson'; name: string; organisation: string; district: string; specialties: string[] }
interface Conversation { id: string; recipientId: string; recipientType: string; recipientName: string; caseReference: string; lastMessage: string; lastMessageAt: string; unreadCount: number }
interface ChatMessage { id: string; senderId: string; body: string; createdAt: string }
const panel = 'rounded-2xl border border-[#E7E0EC] bg-white';
const primary = 'inline-flex items-center justify-center gap-2 rounded-full bg-[#5B2A86] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#451E68] disabled:opacity-50';
const field = 'w-full rounded-xl border border-[#DED6E6] bg-white px-3 py-2.5 text-sm text-[#28232E] outline-none focus:border-[#76509B]';

export default function MessagesPage({ onNavigate }: Props) {
  const { user } = useApp();
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [startingId, setStartingId] = useState('');
  const [messageText, setMessageText] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [form, setForm] = useState({ name: user?.fullName || '', officeTitle: 'LC1 Chairperson', district: user?.district || 'Kampala', subCounty: user?.town || '', parish: '', village: '', phone: user?.phone || '' });

  const headers = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error('Please sign in again to use private messages.');
    return { Authorization: 'Bearer ' + token };
  }, []);

  const loadLists = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const h = await headers();
      const results = await Promise.all([
        fetch('/api/messages/recipients', { headers: h }),
        fetch('/api/messages/conversations', { headers: h }),
      ]);
      const r = await results[0].json();
      const c = await results[1].json();
      if (!results[0].ok) throw new Error(r.error || 'Could not load contacts.');
      if (!results[1].ok) throw new Error(c.error || 'Could not load chats.');
      setRecipients(r.recipients || []);
      setConversations(c.conversations || []);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load messages.'); }
    finally { if (!quiet) setLoading(false); }
  }, [headers]);

  const loadMessages = useCallback(async (id: string, quiet = false) => {
    if (!id) return;
    try {
      const h = await headers();
      const res = await fetch('/api/messages/conversations/' + encodeURIComponent(id) + '/messages', { headers: h });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load conversation.');
      setMessages(data.messages || []);
    } catch (e) { if (!quiet) setError(e instanceof Error ? e.message : 'Could not load messages.'); }
  }, [headers]);

  useEffect(() => { if (user) void loadLists(); else setLoading(false); }, [user?.id, loadLists]);
  useEffect(() => {
    if (!selectedId) { setMessages([]); return; }
    void loadMessages(selectedId);
    const timer = window.setInterval(() => void loadMessages(selectedId, true), 7000);
    return () => window.clearInterval(timer);
  }, [selectedId, loadMessages]);

  const filtered = useMemo(() => recipients.filter((r) => {
    const matchKind = kind === 'all' || r.recipientType === kind;
    const haystack = [r.name, r.organisation, r.district, ...r.specialties].join(' ').toLowerCase();
    return matchKind && haystack.includes(search.toLowerCase());
  }), [recipients, kind, search]);

  const startChat = async (recipient: Recipient) => {
    setStartingId(recipient.id); setError(''); setNotice('');
    try {
      const h = await headers();
      const res = await fetch('/api/messages/conversations', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ recipientId: recipient.id, recipientType: recipient.recipientType }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start chat.');
      const chat = data.conversation as Conversation;
      setConversations((old) => [chat, ...old.filter((x) => x.id !== chat.id)]);
      setSelectedId(chat.id);
      setNotice('Private conversation opened. Share only the information needed to get help.');
      window.history.replaceState({}, '', '/messages/?conversationId=' + encodeURIComponent(chat.id));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start chat.'); }
    finally { setStartingId(''); }
  };

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('conversationId');
    const recipientId = new URLSearchParams(window.location.search).get('recipientId');
    const recipientType = new URLSearchParams(window.location.search).get('recipientType');
    if (id && conversations.some((x) => x.id === id)) setSelectedId(id);
    else if (recipientId && recipients.length) {
      const recipient = recipients.find((x) => x.id === recipientId && x.recipientType === recipientType);
      if (recipient && !startingId) void startChat(recipient);
    }
    // Consume a deep link after the recipient list becomes available.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipients, conversations.length]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedId || !messageText.trim() || sending) return;
    setSending(true); setError('');
    try {
      const h = await headers();
      const res = await fetch('/api/messages/conversations/' + encodeURIComponent(selectedId) + '/messages', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ body: messageText.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Message could not be sent.');
      setMessages((old) => [...old, data.message]);
      setMessageText('');
      await loadLists(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Message could not be sent.'); }
    finally { setSending(false); }
  };

  const registerOffice = async (event: React.FormEvent) => {
    event.preventDefault(); setRegistering(true); setError(''); setNotice('');
    try {
      const h = await headers();
      const res = await fetch('/api/community-contacts/register', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not register the office.');
      setShowRegister(false);
      setNotice('Your Local Council profile is submitted. It will appear in messaging after HakiConnect verifies the office.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not register the office.'); }
    finally { setRegistering(false); }
  };

  const time = (value: string) => {
    const d = new Date(value);
    return value && !Number.isNaN(d.getTime()) ? d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  };

  if (!user) return <AppShell currentPath="/messages/" onNavigate={onNavigate} titleTop="Private" titleBottom="Messages"><section className={panel + ' mx-auto max-w-xl p-6 text-center'}><MessageCircle className="mx-auto h-9 w-9 text-[#5B2A86]" /><h1 className="mt-3 font-display text-xl font-bold">Sign in to message legal support</h1><p className="mt-2 text-sm text-[#766D80]">Private chats are available to registered clients and verified professionals.</p><button onClick={() => onNavigate('/account/login/')} className={primary + ' mt-4'}>Sign in</button></section></AppShell>;

  const selected = conversations.find((x) => x.id === selectedId);
  return (
    <AppShell currentPath="/messages/" onNavigate={onNavigate} titleTop="Your private" titleBottom="Messages">
      <div className="space-y-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div><h1 className="font-display text-2xl font-bold text-[#211A2B]">Messages</h1><p className="mt-1 text-xs text-[#766D80]">Talk with verified lawyers and approved Local Council chairpersons.</p></div>
          <div className="flex gap-2"><button onClick={() => void loadLists(true)} className="rounded-full border border-[#DED3E8] px-3 py-2 text-xs font-semibold text-[#5B2A86]"><RefreshCw className="mr-1 inline h-3.5 w-3.5" />Refresh</button><button onClick={() => setShowRegister((v) => !v)} className="rounded-full border border-[#DED3E8] px-3 py-2 text-xs font-semibold text-[#5B2A86]"><Building2 className="mr-1 inline h-3.5 w-3.5" />Register LC office</button></div>
        </header>
        {error && <div role="alert" className="rounded-xl border border-[#F1C8C3] bg-[#FFF3F1] p-3 text-xs font-semibold text-[#8A1F11]">{error}</div>}
        {notice && <div className="rounded-xl border border-[#CDE5D3] bg-[#F0F8F2] p-3 text-xs text-[#28603B]">{notice}</div>}
        {showRegister && <section className={panel + ' p-4'}><h2 className="font-display font-bold">Register a Local Council office holder</h2><p className="mt-1 text-xs leading-5 text-[#766D80]">HakiConnect administrators must verify the office before it can receive private messages.</p><form onSubmit={registerOffice} className="mt-3 grid gap-2 sm:grid-cols-2">
          <input required className={field} placeholder="Full name" value={form.name} onChange={(e) => setForm((v) => ({ ...v, name: e.target.value }))} />
          <select className={field} value={form.officeTitle} onChange={(e) => setForm((v) => ({ ...v, officeTitle: e.target.value }))}><option>LC1 Chairperson</option><option>LC2 Chairperson</option><option>Local Council Secretary</option></select>
          <select className={field} value={form.district} onChange={(e) => setForm((v) => ({ ...v, district: e.target.value }))}>{UGANDA_DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select>
          <input required className={field} placeholder="Sub-county / Division" value={form.subCounty} onChange={(e) => setForm((v) => ({ ...v, subCounty: e.target.value }))} />
          <input required className={field} placeholder="Parish / Ward" value={form.parish} onChange={(e) => setForm((v) => ({ ...v, parish: e.target.value }))} />
          <input required className={field} placeholder="Village / Cell" value={form.village} onChange={(e) => setForm((v) => ({ ...v, village: e.target.value }))} />
          <input required className={field + ' sm:col-span-2'} placeholder="Official contact phone" value={form.phone} onChange={(e) => setForm((v) => ({ ...v, phone: e.target.value }))} />
          <button disabled={registering} className={primary + ' sm:col-span-2'}>{registering ? 'Submitting…' : 'Submit for verification'}</button>
        </form></section>}
        <div className="grid min-h-[65vh] gap-3 lg:grid-cols-[340px_minmax(0,1fr)]">
          <section className={panel + ' flex min-h-[520px] flex-col overflow-hidden ' + (selectedId ? 'hidden lg:flex' : 'flex')}>
            <div className="border-b border-[#EEE8F2] p-3"><div className="flex justify-between"><h2 className="text-sm font-bold">Your chats</h2><span className="text-[10px] text-[#81778B]">{conversations.length}</span></div><div className="relative mt-2"><Search className="absolute left-3 top-3 h-4 w-4 text-[#9A91A2]" /><input className={field + ' pl-9'} placeholder="Search contacts…" value={search} onChange={(e) => setSearch(e.target.value)} /></div><div className="mt-2 flex gap-1">{[{id:'all',label:'All'},{id:'lawyer',label:'Lawyers'},{id:'community_chairperson',label:'LC offices'}].map((x) => <button key={x.id} onClick={() => setKind(x.id)} className={'rounded-full px-3 py-1.5 text-[10px] font-bold ' + (kind === x.id ? 'bg-[#5B2A86] text-white' : 'bg-[#F5F1F8] text-[#685B75]')}>{x.label}</button>)}</div></div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {loading ? <p className="p-4 text-xs text-[#81778B]">Loading chats…</p> : conversations.filter((x) => x.recipientName.toLowerCase().includes(search.toLowerCase())).map((x) => <button key={x.id} onClick={() => setSelectedId(x.id)} className={'w-full border-b border-[#F0ECF3] px-3 py-3 text-left hover:bg-[#FAF8FC] ' + (selectedId === x.id ? 'bg-[#F5F0F8]' : '')}><span className="block truncate text-xs font-bold">{x.recipientName}</span><span className="mt-1 block truncate text-[11px] text-[#766D80]">{x.lastMessage || 'Start your conversation'}</span><span className="mt-1 block text-[9px] text-[#9A91A2]">{time(x.lastMessageAt)}</span></button>)}
              {!loading && conversations.length === 0 && <p className="p-4 text-xs leading-5 text-[#81778B]">No chats yet. Choose a verified contact below.</p>}
            </div>
            <div className="border-t border-[#EEE8F2] p-3"><h3 className="text-[11px] font-bold text-[#554A60]">Recommended contacts</h3><div className="mt-2 max-h-56 space-y-1 overflow-y-auto">{filtered.map((r) => <div key={r.id} className="flex items-center gap-2 rounded-xl p-2 hover:bg-[#FAF8FC]"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F0EAF5] text-[#5B2A86]">{r.recipientType === 'lawyer' ? <Scale className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-bold">{r.name}</p><p className="truncate text-[10px] text-[#81778B]">{r.district} · {r.recipientType === 'lawyer' ? 'Verified lawyer' : 'Verified LC office'}</p></div><button disabled={startingId === r.id} onClick={() => void startChat(r)} className="rounded-full bg-[#5B2A86] px-3 py-1.5 text-[10px] font-bold text-white">{startingId === r.id ? '…' : 'Chat'}</button></div>)}{!loading && filtered.length === 0 && <p className="py-2 text-[10px] leading-4 text-[#81778B]">No verified contacts match. LC offices appear after administrator verification.</p>}</div></div>
          </section>
          <section className={panel + ' flex min-h-[520px] flex-col overflow-hidden ' + (selectedId ? 'flex' : 'hidden lg:flex')}>
            {selected ? <><div className="flex items-center gap-3 border-b border-[#EEE8F2] px-4 py-3"><button onClick={() => setSelectedId('')} className="lg:hidden"><ArrowLeft className="h-4 w-4 text-[#5B2A86]" /></button><CircleUserRound className="h-8 w-8 text-[#5B2A86]" /><div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold">{selected.recipientName}</h2><p className="text-[10px] text-[#81778B]">{selected.recipientType === 'lawyer' ? 'Verified lawyer' : 'Local Council office'} · Private chat</p></div><span className="inline-flex items-center gap-1 text-[9px] font-semibold text-[#2D7548]"><ShieldCheck className="h-3.5 w-3.5" />Private</span></div>
              <div className="flex-1 space-y-3 overflow-y-auto bg-[#FCFBFD] p-4">{messages.map((m) => <div key={m.id} className={'flex ' + (m.senderId === user.id ? 'justify-end' : 'justify-start')}><div className={'max-w-[85%] rounded-2xl px-3.5 py-2.5 ' + (m.senderId === user.id ? 'rounded-br-md bg-[#5B2A86] text-white' : 'rounded-bl-md border border-[#E8E1ED] bg-white text-[#2B2630]')}><p className="whitespace-pre-wrap break-words text-xs leading-5">{m.body}</p><p className="mt-1 text-right text-[9px] opacity-70">{time(m.createdAt)}</p></div></div>)}{messages.length === 0 && <div className="mx-auto mt-10 max-w-xs text-center"><MessageCircle className="mx-auto h-8 w-8 text-[#C6B6D2]" /><p className="mt-2 text-xs text-[#81778B]">This is the beginning of your private conversation.</p></div>}</div>
              <form onSubmit={send} className="flex items-end gap-2 border-t border-[#EEE8F2] p-3"><textarea value={messageText} onChange={(e) => setMessageText(e.target.value)} maxLength={4000} rows={2} placeholder="Write a message…" className={field + ' min-h-11 resize-y text-xs'} /><button type="submit" disabled={sending || !messageText.trim()} className={primary + ' h-10 px-3'} aria-label="Send message"><Send className="h-4 w-4" /></button></form><p className="bg-white px-4 pb-3 text-[9px] leading-4 text-[#8A8191]">Do not use chat for emergencies. Call 999/112. Never share passwords or PINs.</p>
            </> : <div className="flex flex-1 flex-col items-center justify-center p-8 text-center"><MessageCircle className="h-12 w-12 text-[#D1C3DB]" /><h2 className="mt-3 font-display text-lg font-bold">Your conversations</h2><p className="mt-1 max-w-sm text-xs leading-5 text-[#81778B]">Select a chat or choose a verified lawyer or Local Council chairperson to start.</p></div>}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
