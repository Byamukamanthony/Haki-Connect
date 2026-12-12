import type { AppLanguage } from './types';

export interface TranslationBundle {
  appName: string;
  tagline: string;
  headerTitleTop: string;
  headerTitleBottom: string;
  ctaAsk: string;
  ctaReport: string;
  nav: {
    overview: string;
    ask: string;
    directory: string;
    find: string;
    support: string;
    report: string;
    laws: string;
    dashboard: string;
    portal: string;
    admin: string;
  };
  situationsHeading: string;
  situationsSub: string;
  situations: Array<{ id: string; label: string; category: string; urgent?: boolean }>;
  arrestBannerTitle: string;
  arrestBannerDesc: string;
  arrestBannerCta: string;
  bondVsBailTitle: string;
  policeBondTitle: string;
  courtBailTitle: string;
  directoryTitle: string;
  directorySub: string;
  searchPlaceholder: string;
  filterDistrict: string;
  filterSpecialty: string;
  filterLegalAidOnly: string;
  filterVerifiedOnly: string;
  saveProvider: string;
  savedProvider: string;
  requestReferral: string;
  familyTitle: string;
  familySub: string;
  familySubmit: string;
  privacyNoticeFamily: string;
  findTitle: string;
  findSub: string;
  useMyLocation: string;
  helplinesTitle: string;
  lawsTitle: string;
  lawsSub: string;
  dashboardTitle: string;
  portalTitle: string;
  adminTitle: string;
  auth: {
    signInTitle: string;
    signUpTitle: string;
    continueWithGoogle: string;
    orDivider: string;
    emailOrUsername: string;
    emailLabel: string;
    phoneLabel: string;
    passwordLabel: string;
    confirmPasswordLabel: string;
    fullNameLabel: string;
    districtLabel: string;
    townLabel: string;
    languageLabel: string;
    forgotPassword: string;
    otpLogin: string;
    signInBtn: string;
    signUpBtn: string;
    logoutBtn: string;
  };
  disclaimer: string;
  footer: string;
}

export const TRANSLATIONS: Record<AppLanguage, TranslationBundle> = {
  English: {
    appName: 'HakiConnect',
    tagline: 'Justice closer to home',
    headerTitleTop: 'Justice Closer',
    headerTitleBottom: 'to Home',
    ctaAsk: 'Ask AI',
    ctaReport: 'Report Case',
    nav: {
      overview: 'Overview',
      ask: 'Ask AI',
      directory: 'Legal Aid & Lawyers',
      find: 'Nearby Map',
      support: 'Family Support',
      report: 'Report Case',
      laws: 'Law Library',
      dashboard: 'My Dashboard',
      portal: 'Institutional Dashboard',
      admin: 'Admin',
    },
    situationsHeading: 'What are you dealing with right now?',
    situationsSub: 'Select a situation or describe what happened in your own words.',
    situations: [
      { id: 'family_arrested', label: 'A family member has been arrested.', category: 'Criminal & Bail', urgent: true },
      { id: 'i_was_arrested', label: 'I have been arrested.', category: 'Criminal & Bail', urgent: true },
      { id: 'need_lawyer', label: 'I need a lawyer.', category: 'Directory' },
      { id: 'land_dispute', label: 'I need help with a land dispute.', category: 'Land Act' },
      { id: 'domestic_violence', label: 'I am experiencing domestic violence.', category: 'Protection', urgent: true },
      { id: 'child_protection', label: 'My child needs legal protection.', category: 'Children' },
      { id: 'police_assistance', label: 'I need police assistance.', category: 'Emergency', urgent: true },
      { id: 'lost_income', label: 'My family has lost its primary source of income.', category: 'Family Welfare' },
      { id: 'court_procedures', label: 'I need information about court procedures.', category: 'Courts' },
      { id: 'legal_aid', label: 'I need help accessing legal aid.', category: 'Legal Aid' },
    ],
    arrestBannerTitle: '48-Hour Constitutional Rule & Bail Rights',
    arrestBannerDesc:
      'In Uganda, an arrested person must be brought before a court within 48 hours (Art. 23(4)), informed immediately in a language they understand, and given access to family and a lawyer.',
    arrestBannerCta: 'Open Full Arrest & Bail Guide',
    bondVsBailTitle: 'Police Bond vs Court Bail (Know the Difference)',
    policeBondTitle: 'Police Bond (At Police Station)',
    courtBailTitle: 'Court Bail (Before a Magistrate or Judge)',
    directoryTitle: 'Verified Legal Assistance Directory',
    directorySub:
      'Search Uganda legal aid organizations, law firms, and advocates by district, specialty, and pro bono availability. Verification is strictly reviewed by administrators.',
    searchPlaceholder: 'Search by name, district, town, or legal issue...',
    filterDistrict: 'All Districts',
    filterSpecialty: 'All Specialties',
    filterLegalAidOnly: 'Free / Legal Aid Only',
    filterVerifiedOnly: 'Verified Only',
    saveProvider: 'Save Provider',
    savedProvider: 'Saved',
    requestReferral: 'Request Referral',
    familyTitle: 'Family Needs Assessment & Support Pathways',
    familySub:
      'Share what your household is facing so HakiConnect can match verified child welfare, community, economic, and legal support services near you.',
    familySubmit: 'Identify Support Pathways',
    privacyNoticeFamily:
      'Your privacy is protected. Sensitive questions are optional unless needed for an urgent safety referral.',
    findTitle: 'Find Nearby Police, LC Offices, Courts & Legal Aid',
    findSub:
      'Locate verified Ugandan public institutions alongside live Google Maps results near your current location or district.',
    useMyLocation: 'Use My Location',
    helplinesTitle: 'Free Ugandan Helplines',
    lawsTitle: 'Ugandan Legal Framework & Primary PDFs',
    lawsSub:
      'Authoritative constitutional provisions, Acts of Uganda, and 2022 Bail Guidelines with original ULII PDFs openable in-app.',
    dashboardTitle: 'My Personal Dashboard',
    portalTitle: 'Institutional Legal Services Dashboard',
    adminTitle: 'Administration & Verification Console',
    auth: {
      signInTitle: 'Sign in to HakiConnect',
      signUpTitle: 'Create your HakiConnect account',
      continueWithGoogle: 'Continue with Google',
      orDivider: 'or use email / phone / username',
      emailOrUsername: 'Email, Phone, or Username',
      emailLabel: 'Email address',
      phoneLabel: 'Phone number (e.g. +256 7XX XXX XXX)',
      passwordLabel: 'Password',
      confirmPasswordLabel: 'Confirm password',
      fullNameLabel: 'Full name',
      districtLabel: 'District (Uganda)',
      townLabel: 'Town / Sub-county',
      languageLabel: 'Preferred language',
      forgotPassword: 'Forgot password?',
      otpLogin: 'Sign in with Phone OTP',
      signInBtn: 'Sign in',
      signUpBtn: 'Create account',
      logoutBtn: 'Sign out',
    },
    disclaimer:
      'General legal information grounded in Ugandan law — not a substitute for an advocate.',
    footer: 'HakiConnect · Justice closer to home · Multilingual Ugandan Legal Support',
  },
  Luganda: {
    appName: 'HakiConnect',
    tagline: 'Obwenkanya kumpi n’awaka',
    headerTitleTop: 'Obwenkanya Kumpi',
    headerTitleBottom: 'n’Awaka',
    ctaAsk: 'Buuza AI',
    ctaReport: 'Loopa Omusango',
    nav: {
      overview: 'Awatandikirwa',
      ask: 'Buuza AI',
      directory: 'Looya n’Obuyambi',
      find: 'Maapu y’Obuyambi',
      support: 'Obuyambi bw’Amaka',
      report: 'Loopa Omusango',
      laws: 'Ebitabo by’Amateeka',
      dashboard: 'Akawunti Yange',
      portal: 'Dashibodi y’Ebitongole',
      admin: 'Admin',
    },
    situationsHeading: 'Kiki ky’oyitamu kati?',
    situationsSub: 'Londa embeera gy’olimu oba nnyonnyola mu bigambo byo.',
    situations: [
      { id: 'family_arrested', label: 'Omuntu w’ewaffe akwatiddwa poliisi.', category: 'Emisango n’Okweyimirirwa', urgent: true },
      { id: 'i_was_arrested', label: 'Nkwatiddwa poliisi.', category: 'Emisango n’Okweyimirirwa', urgent: true },
      { id: 'need_lawyer', label: 'Nneetaaga looya.', category: 'Obuyambi bw’Amateeka' },
      { id: 'land_dispute', label: 'Nneetaaga obuyambi ku nkaayana z’ettaka.', category: 'Ettaka' },
      { id: 'domestic_violence', label: 'Nfuna okutulugunyizibwa mu maka.', category: 'Obukuumi', urgent: true },
      { id: 'child_protection', label: 'Omwana wange yeetaaga okukuumibwa mu mateeka.', category: 'Abaana' },
      { id: 'police_assistance', label: 'Nneetaaga obuyambi bwa poliisi.', category: 'Obwangu', urgent: true },
      { id: 'lost_income', label: 'Amaka gaffe gafiiriddwa ensibuko y’ssente.', category: 'Obuyambi bw’Amaka' },
      { id: 'court_procedures', label: 'Nneetaaga okumanya enkola ya kkooti.', category: 'Kkooti' },
      { id: 'legal_aid', label: 'Nneetaaga obuyambi bw’amateeka obw’obwereere.', category: 'Obuyambi' },
    ],
    arrestBannerTitle: 'Etteeka ly’Essaawa 48 n’Eddembe ly’Okweyimirirwa',
    arrestBannerDesc:
      'Mu Uganda, omuntu akwatiddwa alina okutwalibwa mu kkooti munda w’essaawa 48 (Art. 23(4)), okubuulirwa ensonga mu lulimi lw’ategeera, n’okulaba looya n’ab’enganda ze.',
    arrestBannerCta: 'Soma Ebiragiro ku Kukwatibwa',
    bondVsBailTitle: 'Police Bond ne Court Bail (Manya Enjawulo)',
    policeBondTitle: 'Police Bond (Ku Poliisi - Bwereere)',
    courtBailTitle: 'Court Bail (Mu Kkooti)',
    directoryTitle: 'Looya n’Ebitongole by’Obuyambi Ebikakasiddwa',
    directorySub:
      'Noonya looya oba ebitongole ebiyamba abantu ku bwereere mu disitulikiti yo. Abakugu bakeberebwa abakulira omukutu.',
    searchPlaceholder: 'Noonya erinnya, disitulikiti, ekibuga oba ekika ky’omusango...',
    filterDistrict: 'Disitulikiti Zonna',
    filterSpecialty: 'Emisango Gyonna',
    filterLegalAidOnly: 'Obuyambi Bwereere Bokka',
    filterVerifiedOnly: 'Abakakasiddwa Bokka',
    saveProvider: 'Tereka Looya',
    savedProvider: 'Yaterekeddwa',
    requestReferral: 'Saba Okukwataganyizibwa',
    familyTitle: 'Okukebera Ebyetaago by’Amaka n’Obuyambi',
    familySub:
      'Buulira HakiConnect embeera y’amaka go tukwataganye n’obuyambi bw’abaana, LC, ebyenfuna n’amateeka kumpi naawe.',
    familySubmit: 'Zuula Obuyambi Obukugwanira',
    privacyNoticeFamily:
      'Ebikwata ku maka go bikuumibwa mu kyama. Ebibuuzo ebikwatagana n’obukuumi si bya buwaze okuggyako nga kyetaagisa okuyambibwa mangu.',
    findTitle: 'Zuula Poliisi, LC, Kkooti n’Obuyambi Kumpi Naawe',
    findSub: 'Laba ebitongole ebikakasiddwa mu Uganda n’ebifo ku Google Maps.',
    useMyLocation: 'Kozesa Ekifo Kyange',
    helplinesTitle: 'Essimu z’Obuyambi eza Bwereere',
    lawsTitle: 'Amateeka ga Uganda n’Ebiwandiiko Ebitongole (PDF)',
    lawsSub: 'Ssemateeka wa 1995, Amateeka g’Ettaka, Amaka, Emirimu n’Okweyimirirwa.',
    dashboardTitle: 'Akawunti Yange ne Byaterekeddwa',
    portalTitle: 'Dashibodi y’Ebitongole eby’Amateeka',
    adminTitle: 'Okuddukanya n’Okukakasa Abakugu',
    auth: {
      signInTitle: 'Yingira mu HakiConnect',
      signUpTitle: 'Ggulawo Akawunti ya HakiConnect',
      continueWithGoogle: 'Yingira ne Google',
      orDivider: 'oba kozesa Email / Essimu',
      emailOrUsername: 'Email, Essimu, oba Erinnya',
      emailLabel: 'Email yo',
      phoneLabel: 'Nnamba y’essimu (nga +256 7XX XXX XXX)',
      passwordLabel: 'Ekigambo ky’ekyama',
      confirmPasswordLabel: 'Ddamu ekigambo ky’ekyama',
      fullNameLabel: 'Amannya go gonna',
      districtLabel: 'Disitulikiti',
      townLabel: 'Ekibuga / Gombolola',
      languageLabel: 'Olulimi lw’oyagala',
      forgotPassword: 'Weerabidde ekigambo ky’ekyama?',
      otpLogin: 'Yingira ne koodi ku ssimu (OTP)',
      signInBtn: 'Yingira',
      signUpBtn: 'Ggulawo Akawunti',
      logoutBtn: 'Ffuluma',
    },
    disclaimer:
      'Bino bimanyisa mateeka ga Uganda mu ngeri ennyangu — tebiddira kifo kya looya.',
    footer: 'HakiConnect · Obwenkanya kumpi n’awaka · Obuyambi mu nnimi ez’enjawulo',
  },
  Kiswahili: {
    appName: 'HakiConnect',
    tagline: 'Haki karibu na nyumbani',
    headerTitleTop: 'Haki Karibu',
    headerTitleBottom: 'na Nyumbani',
    ctaAsk: 'Uliza AI',
    ctaReport: 'Ripoti Kesi',
    nav: {
      overview: 'Mwanzo',
      ask: 'Uliza AI',
      directory: 'Mawakili na Msaada',
      find: 'Ramani ya Msaada',
      support: 'Msaada wa Familia',
      report: 'Ripoti Kesi',
      laws: 'Maktaba ya Sheria',
      dashboard: 'Dashibodi Yangu',
      portal: 'Dashibodi ya Taasisi',
      admin: 'Utawala',
    },
    situationsHeading: 'Unakabiliana na hali gani sasa hivi?',
    situationsSub: 'Chagua hali iliyopo au eleza kilichotokea kwa maneno yako mwenyewe.',
    situations: [
      { id: 'family_arrested', label: 'Mwanafamilia amekamatwa.', category: 'Jinai na Dhamana', urgent: true },
      { id: 'i_was_arrested', label: 'Nimekamatwa na polisi.', category: 'Jinai na Dhamana', urgent: true },
      { id: 'need_lawyer', label: 'Ninahitaji wakili.', category: 'Orodha ya Mawakili' },
      { id: 'land_dispute', label: 'Ninahitaji msaada wa mgogoro wa ardhi.', category: 'Sheria ya Ardhi' },
      { id: 'domestic_violence', label: 'Ninakumbwa na ukatili wa nyumbani.', category: 'Ulinzi', urgent: true },
      { id: 'child_protection', label: 'Mtoto wangu anahitaji ulinzi wa kisheria.', category: 'Watoto' },
      { id: 'police_assistance', label: 'Ninahitaji msaada wa polisi.', category: 'Dharura', urgent: true },
      { id: 'lost_income', label: 'Familia yangu imepoteza chanzo kikuu cha mapato.', category: 'Ustawi wa Familia' },
      { id: 'court_procedures', label: 'Ninahitaji maelezo kuhusu taratibu za mahakama.', category: 'Mahakama' },
      { id: 'legal_aid', label: 'Ninahitaji msaada wa kupata huduma ya kisheria.', category: 'Msaada wa Kisheria' },
    ],
    arrestBannerTitle: 'Sheria ya Katiba ya Saa 48 na Haki za Dhamana',
    arrestBannerDesc:
      'Nchini Uganda, mtu aliyekamatwa lazima afikishwe mahakamani ndani ya saa 48 (Ibara ya 23(4)), aelezwe sababu kwa lugha anayoielewa, na aruhusiwe kuwasiliana na familia na wakili.',
    arrestBannerCta: 'Fungua Mwongozo wa Kukamatwa na Dhamana',
    bondVsBailTitle: 'Dhamana ya Polisi (Police Bond) vs Dhamana ya Mahakama (Court Bail)',
    policeBondTitle: 'Dhamana ya Polisi (Kituoni - Bure)',
    courtBailTitle: 'Dhamana ya Mahakama (Mbele ya Hakimu au Jaji)',
    directoryTitle: 'Orodha ya Msaada wa Kisheria Uliothibitishwa',
    directorySub:
      'Tafuta mashirika ya msaada wa kisheria, mawakili na kampuni za sheria kwa wilaya, utaalamu, na huduma za bure.',
    searchPlaceholder: 'Tafuta kwa jina, wilaya, mji au tatizo la kisheria...',
    filterDistrict: 'Wilaya Zote',
    filterSpecialty: 'Utaalamu Wote',
    filterLegalAidOnly: 'Msaada wa Bure Pekee',
    filterVerifiedOnly: 'Waliothibitishwa Pekee',
    saveProvider: 'Hifadhi Mtoa Huduma',
    savedProvider: 'Imehifadhiwa',
    requestReferral: 'Omba Rufaa / Ushauri',
    familyTitle: 'Tathmini ya Mahitaji ya Familia na Njia za Msaada',
    familySub:
      'Eleza hali ya kaya yako ili HakiConnect ikuunganishe na huduma za ustawi wa watoto, jamii, uchumi na sheria.',
    familySubmit: 'Tambua Njia za Msaada',
    privacyNoticeFamily:
      'Faragha yako inalindwa. Maswali nyeti ni ya hiari isipokuwa yanapohitajika kwa usalama wa haraka.',
    findTitle: 'Tafuta Polisi, Ofisi za LC, Mahakama na Msaada Karibu Nawe',
    findSub: 'Tazama taasisi zilizothibitishwa nchini Uganda pamoja na matokeo ya Google Maps.',
    useMyLocation: 'Tumia Mahali Nilipo',
    helplinesTitle: 'Nambari za Msaada za Bure Uganda',
    lawsTitle: 'Mfumo wa Sheria za Uganda na PDF Rasmi',
    lawsSub:
      'Katiba ya 1995, Sheria ya Ardhi, Ukatili wa Nyumbani, Mirathi, Ajira, na Miongozo ya Dhamana 2022.',
    dashboardTitle: 'Dashibodi Yangu Binafsi',
    portalTitle: 'Dashibodi ya Taasisi za Kisheria',
    adminTitle: 'Dashibodi ya Utawala na Uthibitishaji',
    auth: {
      signInTitle: 'Ingia HakiConnect',
      signUpTitle: 'Fungua Akaunti ya HakiConnect',
      continueWithGoogle: 'Endelea na Google',
      orDivider: 'au tumia Barua Pepe / Simu',
      emailOrUsername: 'Barua Pepe, Simu, au Jina la Mtumiaji',
      emailLabel: 'Anwani ya barua pepe',
      phoneLabel: 'Nambari ya simu (mfano +256 7XX XXX XXX)',
      passwordLabel: 'Nenosiri',
      confirmPasswordLabel: 'Thibitisha nenosiri',
      fullNameLabel: 'Jina kamili',
      districtLabel: 'Wilaya (Uganda)',
      townLabel: 'Mji / Kata',
      languageLabel: 'Lugha unayopendelea',
      forgotPassword: 'Umesahau nenosiri?',
      otpLogin: 'Ingia kwa msimbo wa simu (OTP)',
      signInBtn: 'Ingia',
      signUpBtn: 'Fungua Akaunti',
      logoutBtn: 'Toka',
    },
    disclaimer:
      'Hii ni taarifa ya jumla ya sheria za Uganda — si mbadala wa wakili aliyesajiliwa.',
    footer: 'HakiConnect · Haki karibu na nyumbani · Msaada wa Kisheria wa Lugha Nyingi',
  },
};
