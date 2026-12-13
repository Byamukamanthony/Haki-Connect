import React, { useState } from 'react';
import { Building2, Scale } from 'lucide-react';
import type { LegalProvider } from '../types';

export const HAKI_IMAGES = {
  highCourtKampala: '/src/assets/photos/high_court_kampala.jpg',
  highCourtGulu: '/src/assets/photos/high_court_gulu.jpg',
  makerere: '/src/assets/photos/makerere_university.jpg',
  lawLibrary: '/src/assets/photos/law_library_shelves.jpg',
  womenCooperative: '/src/assets/photos/uganda_women_cooperative.jpg',
  kampalaWorkers: '/src/assets/photos/kampala_owino_workers.jpg',
  parliament: '/src/assets/photos/uganda_parliament.jpg',
  farmland: '/src/assets/photos/uganda_farmland_wobulenzi.jpg',
  schoolchildren: '/src/assets/photos/uganda_schoolchildren.jpg',
} as const;

export interface AgencyMediaEntry {
  src: string;
  alt: string;
  caption: string;
}

export const AGENCY_MEDIA_MAP: Record<string, AgencyMediaEntry> = {
  'prov-fida-kampala': {
    src: HAKI_IMAGES.womenCooperative,
    alt: 'Ugandan women gathering outdoors for a community rights and cooperative meeting',
    caption: 'Women & family rights outreach · National intake & Lira',
  },
  'prov-jcu-kampala': {
    src: HAKI_IMAGES.highCourtKampala,
    alt: 'High Court of Uganda building in Kampala',
    caption: 'Justice Centres Uganda · Judiciary legal aid service',
  },
  'prov-uls-lap': {
    src: HAKI_IMAGES.highCourtGulu,
    alt: 'High Court Northern Circuit and Chief Magistrate Court in Gulu, Uganda',
    caption: 'ULS Legal Aid Project · Gulu regional branch',
  },
  'prov-laspnet': {
    src: HAKI_IMAGES.lawLibrary,
    alt: 'Bound African law journals and statutory volumes on library shelves',
    caption: 'National network of 40+ legal aid service providers',
  },
  'prov-pla-kampala': {
    src: HAKI_IMAGES.kampalaWorkers,
    alt: 'St. Balikuddembe Owino Market traders and workers in Kampala, Uganda',
    caption: 'Workers rights & informal sector clinic · Kampala',
  },
  'prov-rlp-kampala': {
    src: HAKI_IMAGES.makerere,
    alt: 'Makerere University Main Building Ivory Tower in Kampala, Uganda',
    caption: 'Makerere University School of Law · Public legal clinic',
  },
  'prov-fhri-kampala': {
    src: HAKI_IMAGES.parliament,
    alt: 'Parliament of the Republic of Uganda entrance in Kampala',
    caption: 'Human rights monitoring, detention & civic justice',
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
            <div className="text-[11px] font-medium text-white/90 truncate">{media.caption}</div>
          </div>
          <span className="text-[11px] font-semibold text-white/95 whitespace-nowrap shrink-0">
            {provider.district}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden bg-gradient-to-br from-[#2B1740] via-[#452465] to-[#5B2A86] text-white`}
    >
      <div className="relative h-full p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E9DDF2]">
            <Building2 className="w-4 h-4" />
            {provider.providerType.replace(/_/g, ' ')}
          </span>
          <span className="text-[11px] font-semibold text-white/85">{provider.district}</span>
        </div>
        <div>
          <div className="font-display font-bold text-lg leading-snug text-white max-w-xs">
            {provider.name}
          </div>
          <div className="text-xs text-white/80 mt-1">
            {provider.town}, {provider.district}
          </div>
        </div>
      </div>
    </div>
  );
}
