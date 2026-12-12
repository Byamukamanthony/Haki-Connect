export interface AuthUser {
  id: string;
  username: string;
}

export interface CaseItem {
  id: string;
  caseNumber: string;
  lat: string;
  lng: string;
  place: string;
  disputeType: string;
  description: string;
  phone: string;
  councilLevel: string;
  status: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  fileName?: string;
}

declare global {
  interface Window {
    // Leaflet global loaded via index.html script tag
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L?: any;
    // Web Speech API
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    SpeechRecognition?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    webkitSpeechRecognition?: any;
  }
}
