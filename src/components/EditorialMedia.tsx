import React, { useState } from 'react';
import { Building2, Scale, ShieldCheck } from 'lucide-react';
import type { LegalProvider } from '../types';

export const HAKI_IMAGES = {
  heroJustice: '/src/assets/images/hero_uganda_justice_1797162406118.jpg',
  fidaClinic: '/src/assets/images/agency_fida_uganda_1797162404500.jpg',
  justiceCentres: '/src/assets/images/agency_justice_centres_1797162405047.jpg',
  ulsChambers: '/src/assets/images/agency_uls_legal_aid_1797162405718.jpg',
  plaWorkshop: '/src/assets/images/agency_pla_labour_1797162406128.jpg',
  refugeeClinic: '/src/assets/images/agency_refugee_makerere_1797162406574.jpg',
} as const;

export interface AgencyMediaEntry {
  src: string;
  alt: string;
  caption: string;
}

export const AGENCY_MEDIA_MAP: Record<string, AgencyMediaEntry> = {
  'prov-fida-kampala': {
    src: HAKI_IMAGES.fidaClinic,
    alt: 'FIDA-Uganda legal advocate consulting with a Ugandan mother over family and land documents',
    caption: 'Women & family rights clinic · National intake & Lira office',
  },
  'prov-jcu-kampala': {
    src: HAKI_IMAGES.justiceCentres,
    alt: 'Justice Centres Uganda regional court and legal aid centre courtyard',
    caption: 'Lira High Court regional legal aid centre',
  },
  'prov-uls-lap': {
    src: HAKI_IMAGES.ulsChambers,
    alt: 'Uganda Law Society Legal Aid Project defense advocate reviewing constitutional statutes',
    caption: 'Gulu branch legal aid & criminal defence chambers',
  },
  'prov-laspnet': {
    src: HAKI_IMAGES.heroJustice,
    alt: 'LASPNET national legal aid resource library and mediation table in Kampala',
    caption: 'National network coordinating 40+ Ugandan legal aid NGOs',
  },
  'prov-pla-kampala': {
    src: HAKI_IMAGES.plaWorkshop,
    alt: 'Platform for Labour Action community paralegal and workers rights workshop in Kampala',
    caption: 'Employment justice & workers rights clinic',
  },
  'prov-rlp-kampala': {
    src: HAKI_IMAGES.refugeeClinic,
    alt: 'Refugee Law Project legal clinic pavilion at Makerere University in Kampala',
    caption: 'Makerere University School of Law public legal clinic',
  },
};

export function ResilientPhoto({
  src,
  alt,
  className = '',
  fallbackTitle,
  fallbackSubtitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#32164B] via-[#5B2A86] to-[#451E68] text-white flex flex-col justify-end p-5 ${className}`}
      >
        <Scale className="w-7 h-7 text-white/80 mb-2" />
        {fallbackTitle && (
          <div className="font-display font-bold text-base leading-snug">{fallbackTitle}</div>
        )}
        {fallbackSubtitle && (
          <div className="text-xs text-white/80 mt-0.5">{fallbackSubtitle}</div>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ProviderVisualHeader({
  provider,
  heightClass = 'h-48 sm:h-52',
}: {
  provider: LegalProvider;
  heightClass?: string;
}) {
  const media = AGENCY_MEDIA_MAP[provider.id];

  if (media) {
    return (
      <div className={`relative w-full ${heightClass} overflow-hidden bg-[#EBE6DF]`}>
        <ResilientPhoto
          src={media.src}
          alt={media.alt}
          fallbackTitle={provider.name}
          fallbackSubtitle={`${provider.town}, ${provider.district}`}
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#1E1A24]/80 via-[#1E1A24]/20 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 px-4 py-3 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-white/85 truncate">{media.caption}</div>
          </div>
          <span className="text-[11px] font-semibold text-white/95 whitespace-nowrap shrink-0">
            {provider.district}
          </span>
        </div>
      </div>
    );
  }

  // Bespoke institutional architectural/crest cover for secondary slots (e.g. FHRI or newly joined practices)
  const isHumanRightsHouse = provider.id === 'prov-fhri-kampala';
  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden bg-gradient-to-br from-[#2B1740] via-[#452465] to-[#5B2A86] text-white`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 480 240"
        className="absolute inset-0 w-full h-full opacity-25"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id={`grid-${provider.id}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="480" height="240" fill={`url(#grid-${provider.id})`} />
        <g stroke="rgba(255,255,255,0.35)" fill="none" strokeWidth="1.5">
          <path d="M295 190 V92 M325 190 V92 M355 190 V92 M385 190 V92 M415 190 V92" />
          <path d="M280 92 L355 46 L430 92 Z" />
          <path d="M275 190 H435" />
          <circle cx="355" cy="70" r="8" />
        </g>
      </svg>
      <div className="relative h-full p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E9DDF2]">
            {isHumanRightsHouse ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <Building2 className="w-4 h-4" />
            )}
            {isHumanRightsHouse ? 'Human Rights House · Nsambya' : provider.providerType.replace(/_/g, ' ')}
          </span>
          <span className="text-[11px] font-semibold text-white/85">{provider.district}</span>
        </div>
        <div>
          <div className="font-display font-bold text-lg leading-snug text-white max-w-xs">
            {isHumanRightsHouse
              ? 'Foundation for Human Rights Initiative'
              : provider.name}
          </div>
          <div className="text-xs text-white/80 mt-1">
            {isHumanRightsHouse
              ? '48-hour detention monitoring, pre-trial rights & paralegal defence'
              : `${provider.town}, ${provider.district}`}
          </div>
        </div>
      </div>
    </div>
  );
}
