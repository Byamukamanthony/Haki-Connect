import React from 'react';
import { Check, CreditCard, FileText, MessageSquareText, ShieldCheck, Wallet } from 'lucide-react';
import AppShell from '../components/AppShell';

export default function PlansPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return <AppShell currentPath="/plans/" onNavigate={onNavigate} titleTop="Simple, transparent" titleBottom="Pricing">
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-5 sm:px-6">
      <section className="rounded-2xl border border-[#E6DDED] bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3"><ShieldCheck className="h-6 w-6 text-[#5B2A86]" /><div><h1 className="font-display text-xl font-bold text-[#211A2B]">Access to justice, with clear pricing</h1><p className="mt-1 text-sm leading-6 text-[#766D80]">These are HakiConnect’s planned prices. Payments are not connected yet, so nothing is charged or marked as paid.</p></div></div>
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"><strong>Launch mode:</strong> Messaging, case reporting and previous cases remain available at no charge for now. Lawyer referrals can still be submitted; the fee is displayed but not collected yet.</div>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col rounded-2xl border border-[#D9C9E6] bg-white p-5 shadow-sm"><h2 className="font-display text-lg font-bold text-[#211A2B]">HakiConnect Premium</h2><p className="mt-3 text-3xl font-extrabold text-[#5B2A86]">$3 <span className="text-sm font-semibold text-[#766D80]">/ month</span></p><p className="mt-2 text-xs text-[#766D80]">Planned monthly subscription includes:</p><ul className="mt-4 flex-1 space-y-3 text-sm text-[#42394A]"><li className="flex gap-2"><MessageSquareText className="h-4 w-4 shrink-0 text-[#5B2A86]" /> Private messaging with recommended lawyers and approved Local Council contacts</li><li className="flex gap-2"><FileText className="h-4 w-4 shrink-0 text-[#5B2A86]" /> Submit and track case reports</li><li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-[#5B2A86]" /> Access previous cases and saved records</li></ul><button onClick={() => onNavigate('/account/cases/')} className="mt-5 w-full rounded-full bg-[#5B2A86] px-4 py-3 text-xs font-bold text-white">Continue using HakiConnect</button></section>
        <section className="flex flex-col rounded-2xl border border-[#E6DDED] bg-white p-5 shadow-sm"><h2 className="font-display text-lg font-bold text-[#211A2B]">Lawyer request</h2><p className="mt-3 text-3xl font-extrabold text-[#5B2A86]">UGX 20,000</p><p className="mt-2 text-xs leading-5 text-[#766D80]">Planned one-time fee for each lawyer referral request.</p><div className="mt-4 flex-1 rounded-xl bg-[#FAF8FC] p-3 text-xs leading-5 text-[#5F5668]"><div className="flex gap-2"><Wallet className="h-4 w-4 shrink-0 text-[#5B2A86]" /><span>Referral requests are currently submitted without payment. The fee will not be collected until a payment provider is connected.</span></div></div><button onClick={() => onNavigate('/directory/')} className="mt-5 w-full rounded-full border border-[#5B2A86] px-4 py-3 text-xs font-bold text-[#5B2A86]">Find a lawyer</button></section>
      </div>
      <p className="flex items-start gap-2 px-1 text-[11px] leading-5 text-[#81778B]"><CreditCard className="mt-0.5 h-4 w-4 shrink-0" /> No card or Mobile Money details are requested in launch mode. Emergency guidance and contacts remain accessible.</p>
    </div>
  </AppShell>;
}
