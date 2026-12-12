export type CaseLawCategory =
  | 'Criminal law'
  | 'Bail and detention'
  | 'Land and property'
  | 'Employment law'
  | 'Family law'
  | 'Human rights';

export interface UgandanCaseLaw {
  id: string;
  title: string;
  citation: string;
  court: string;
  date: string;
  category: CaseLawCategory;
  tags: string[];
  principle: string;
  howToUse: string;
  limits: string;
  url: string;
  authority: 'Binding' | 'Persuasive' | 'High Court authority';
}

export const UGANDA_CASE_LAW: UgandanCaseLaw[] = [
  {
    id: 'kuuku-amos-2025',
    title: 'Kuuku Amos and Others v Attorney General',
    citation: '[2025] UGCC 18',
    court: 'Constitutional Court of Uganda',
    date: '13 October 2025',
    category: 'Bail and detention',
    tags: ['cash bail', 'bail conditions', 'reasonableness', 'review', 'refund'],
    principle: 'Cash bail is not automatically unconstitutional. Bail conditions must be reasonably imposed; an accused person who considers a condition unreasonable may seek review and, where appropriate, a refund.',
    howToUse: 'Use when a user asks whether cash bail is lawful, challenges an excessive condition, or asks how to contest or recover bail money. Ask which court imposed it, the amount, the offence, and the reasons recorded.',
    limits: 'Do not use this case to claim that every cash-bail amount is fair or that bail must always be granted. The reasonableness of the actual condition remains fact-sensitive.',
    url: 'https://ulii.org/en/akn/ug/judgment/ugcc/2025/18/eng@2025-10-13',
    authority: 'Binding',
  },
  {
    id: 'bonafacio-mulugga-2025',
    title: 'Bonafacio Mulugga and Others v Attorney General',
    citation: '[2025] UGCC 17',
    court: 'Constitutional Court of Uganda',
    date: '10 October 2025',
    category: 'Bail and detention',
    tags: ['pre-trial detention', 'post-committal', 'delay', 'speedy trial', 'remand'],
    principle: 'Unreasonable post-committal detention lasting years without trial may violate the rights to a fair and speedy hearing and the presumption of innocence.',
    howToUse: 'Use where a user describes prolonged remand after committal. Establish the dates of arrest, committal, each court appearance, adjournments, and the offence before explaining possible constitutional remedies.',
    limits: 'Do not treat every delay as automatically unconstitutional. The duration, reasons for delay, procedural history, and precise holding must be checked against the full judgment.',
    url: 'https://ulii.org/en/akn/ug/judgment/ugcc/2025/17/eng@2025-10-10',
    authority: 'Binding',
  },
  {
    id: 'twongo-uganda-2024',
    title: 'Twongo v Uganda',
    citation: '[2024] UGSC 48',
    court: 'Supreme Court of Uganda',
    date: '13 December 2024',
    category: 'Criminal law',
    tags: ['identification', 'single witness', 'identification parade', 'police records', 'criminal appeal', 'evidence'],
    principle: 'A conviction may be unsafe where visual identification by a single witness is not adequately supported by contemporaneous records and important witnesses are not called.',
    howToUse: 'Use when a user disputes identification of a suspect or describes a prosecution relying on one identifying witness. Ask about lighting, distance, duration, prior familiarity, first description, identification procedures, and missing witnesses or records.',
    limits: 'This is not a rule that a single witness can never sustain a conviction. Assess the complete evidence and the applicable appellate standard.',
    url: 'https://ulii.org/en/akn/ug/judgment/ugsc/2024/48/eng@2024-12-13',
    authority: 'Binding',
  },
  {
    id: 'byabagambi-uganda-2004',
    title: 'Byabagambi Gabriel v Uganda',
    citation: '[2004] UGSC 5',
    court: 'Supreme Court of Uganda',
    date: '14 January 2004',
    category: 'Criminal law',
    tags: ['self-defence', 'provocation', 'homicide', 'manslaughter', 'excessive force'],
    principle: 'The Court recognised self-defence in the circumstances even though the force used was excessive; the murder conviction was substituted with manslaughter.',
    howToUse: 'Use when explaining the distinction between self-defence, excessive force, provocation, and malice aforethought in a homicide allegation. Carefully compare the immediacy and nature of the threat and the response.',
    limits: 'Do not imply that excessive force is always excused or that this case creates an automatic manslaughter outcome. Its result depended on its particular facts.',
    url: 'https://ulii.org/en/akn/ug/judgment/ugsc/2004/5/eng@2004-01-14',
    authority: 'Binding',
  },
  {
    id: 'kampala-dlb-nhcc-2005',
    title: 'Kampala District Land Board and Another v National Housing and Construction Corporation',
    citation: '[2005] UGSC 20',
    court: 'Supreme Court of Uganda',
    date: '25 August 2005',
    category: 'Land and property',
    tags: ['bona fide occupant', 'land title', 'long occupation', 'fraud', 'Article 237', 'Land Act'],
    principle: 'Long, qualifying occupation may attract bona fide occupant protection; registration obtained fraudulently to defeat that interest may be challenged.',
    howToUse: 'Use for kibanja and competing-title disputes. Ask when occupation began, whether it was open and unchallenged, the nature of use or development, the title history, and any alleged fraud.',
    limits: 'Do not say that any long occupation defeats a registered title. The statutory definition, relevant cut-off dates, proof, and later amendments must be checked.',
    url: 'https://ulii.org/en/akn/ug/judgment/ugsc/2005/20/eng@2005-08-25',
    authority: 'Binding',
  },
  {
    id: 'tuhirirwe-rwamuhanda-2009',
    title: 'George Tuhirirwe v Carolina Rwamuhanda',
    citation: '[2009] UGSC 5',
    court: 'Supreme Court of Uganda',
    date: '20 January 2009',
    category: 'Land and property',
    tags: ['lawful occupant', 'bona fide occupant', 'Land Act section 29', 'evidence', 'appellate record'],
    principle: 'The Court considered the statutory meaning of lawful and bona fide occupant under section 29 of the Land Act and emphasised that an appellate court should not rely on material that was not tendered at trial.',
    howToUse: 'Use when a user asks whether their occupation falls within the Land Act categories or how documentary evidence must be placed on the court record. Identify the entry basis, owner consent, dates, and documents formally admitted.',
    limits: 'The decision does not mean every occupant qualifies. Apply the statutory definition to the facts and verify the current revised Act.',
    url: 'https://ulii.org/en/akn/ug/judgment/ugsc/2009/5/eng@2009-01-20',
    authority: 'Binding',
  },
  {
    id: 'madhvani-mugarura-2010',
    title: 'Mujibhai Madhvani & Co. Ltd. & Another v Francis Mugarura & 35 Others',
    citation: '[2010] UGSC 21',
    court: 'Supreme Court of Uganda',
    date: '20 October 2010',
    category: 'Employment law',
    tags: ['employment contract', 'terminal benefits', 'terms of service', 'estoppel', 'employer obligations'],
    principle: 'The Expropriated Properties Act did not automatically nullify employment contracts; employer documents and conduct supported employees’ entitlement to terminal benefits under the applicable terms.',
    howToUse: 'Use where an employment dispute concerns agreed terms, employer representations, terminal benefits, or an employer denying obligations after having acted on them. Ask for the contract, staff policies, board decisions, payslips, and termination documents.',
    limits: 'The case arose from a particular historical statutory and corporate context. Do not apply its result mechanically to ordinary termination, current statutory severance, or every employee benefit claim.',
    url: 'https://ulii.org/en/akn/ug/judgment/ugsc/2010/21/eng@2010-10-20',
    authority: 'Binding',
  },
  {
    id: 'fhri-attorney-general-2025',
    title: 'Foundation for Human Rights Initiative and Others v Attorney General of Uganda',
    citation: '[2025] UGCC 10',
    court: 'Constitutional Court of Uganda',
    date: '11 August 2025',
    category: 'Human rights',
    tags: ['human rights', 'sentencing', 'remission', 'separation of powers', 'cruel punishment', 'Article 24', 'Article 126'],
    principle: 'The Constitutional Court held that directing sentences to be served without remission intrudes on the constitutional allocation of judicial power; it did not hold that every lengthy fixed-term sentence is automatically unconstitutional.',
    howToUse: 'Use when a user asks about a sentence expressly imposed without remission, judicial power over sentencing, or constitutional challenges to punishment. Check the exact sentence, statutory provision, sentencing order, and current remission law.',
    limits: 'Do not tell a prisoner that a sentence above 30 years is automatically unconstitutional. The Court rejected a categorical rule that all lengthy fixed-term sentences are unconstitutional.',
    url: 'https://ulii.org/en/akn/ug/judgment/ugcc/2025/10/eng@2025-08-11',
    authority: 'Binding',
  },
  {
    id: 'tibenderana-reem-2015',
    title: 'Tibenderana v Reem Al-Torki',
    citation: '[2015] UGHCFD 41',
    court: 'High Court of Uganda, Family Division',
    date: '3 March 2015',
    category: 'Family law',
    tags: ['divorce', 'child custody', 'best interests', 'desertion', 'welfare'],
    principle: 'In a divorce matter, custody was considered through the best-interests-of-the-child principle; the judgment also addressed proof of desertion.',
    howToUse: 'Use as a persuasive example when explaining how a family court may approach child welfare and custody in divorce proceedings. Focus on the child’s needs, care history, safety, schooling, and each parent’s circumstances.',
    limits: 'A High Court Family Division decision is not a Supreme Court precedent. Custody is fact-specific and current Children Act provisions and later appellate decisions take priority.',
    url: 'https://ulii.org/en/akn/ug/judgment/ughcfd/2015/41/eng@2015-03-03',
    authority: 'High Court authority',
  },
];

const CATEGORY_TERMS: Record<CaseLawCategory, string[]> = {
  'Criminal law': ['criminal', 'murder', 'theft', 'assault', 'evidence', 'witness', 'identification', 'self-defence', 'provocation', 'homicide', 'conviction', 'sentence', 'appeal'],
  'Bail and detention': ['bail', 'cash bail', 'police bond', 'remand', 'detention', 'arrest', 'committal', 'custody', '48 hours', 'surety', 'release'],
  'Land and property': ['land', 'kibanja', 'tenant', 'occupant', 'eviction', 'title', 'boundary', 'mailo', 'customary', 'lease', 'property', 'busuulu'],
  'Employment law': ['employment', 'employee', 'employer', 'salary', 'wage', 'dismissal', 'termination', 'severance', 'terminal benefits', 'contract', 'workplace'],
  'Family law': ['family', 'divorce', 'custody', 'child', 'children', 'maintenance', 'spouse', 'marriage', 'inheritance', 'succession', 'widow'],
  'Human rights': ['human rights', 'constitutional', 'fair trial', 'torture', 'discrimination', 'liberty', 'speedy trial', 'unlawful detention'],
};

export function getRelevantUgandanCases(question: string, limit = 3): UgandanCaseLaw[] {
  const normalized = question.toLowerCase();
  const terms = new Set(normalized.match(/[a-z0-9-]{3,}/g) || []);
  const ranked = UGANDA_CASE_LAW.map((item) => {
    let score = 0;
    for (const tag of item.tags) {
      if (normalized.includes(tag.toLowerCase())) score += 4;
      else if (terms.has(tag.toLowerCase())) score += 2;
    }
    for (const term of CATEGORY_TERMS[item.category]) {
      if (normalized.includes(term)) score += term.includes(' ') ? 3 : 1;
    }
    for (const term of terms) {
      if (item.title.toLowerCase().includes(term) || item.principle.toLowerCase().includes(term)) score += 1;
    }
    return { item, score };
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);
  return ranked.slice(0, limit).map(({ item }) => item);
}
