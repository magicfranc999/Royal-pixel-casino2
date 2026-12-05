import { GameSession, MinigameActionPayload, PlayingCard, SpanishCard } from '../types/minigames';

export type AppMode = 'start' | 'solo' | 'host' | 'controller';

export type Direction = 'down' | 'up' | 'left' | 'right';

export type PlayerStatus = 'active' | 'eliminated' | 'winner';

export type StationId =
  | 'slots'
  | 'high_low'
  | 'blackjack'
  | 'roulette'
  | 'horse_racing'
  | 'poker'
  | 'truco'
  | 'cashier';

export interface AvatarPalette {
  id: string;
  label: string;
  suit: string;
  suitShadow: string;
  shirt: string;
  hatOrTie: string;
  hair: string;
  skin: string;
  swatchHex: string;
}

export const AVATAR_PALETTES: AvatarPalette[] = [
  {
    id: 'royal-gold',
    label: 'Dorado Real',
    suit: '#D97706',
    suitShadow: '#92400E',
    shirt: '#FEF3C7',
    hatOrTie: '#991B1B',
    hair: '#3F2312',
    skin: '#FCD5B5',
    swatchHex: '#EAB308',
  },
  {
    id: 'velvet-crimson',
    label: 'Terciopelo Rojo',
    suit: '#BE123C',
    suitShadow: '#881337',
    shirt: '#FFF1F2',
    hatOrTie: '#FACC15',
    hair: '#1E1B18',
    skin: '#F5C49E',
    swatchHex: '#E11D48',
  },
  {
    id: 'emerald-ace',
    label: 'Esmeralda',
    suit: '#059669',
    suitShadow: '#065F46',
    shirt: '#ECFDF5',
    hatOrTie: '#F59E0B',
    hair: '#451A03',
    skin: '#FCD5B5',
    swatchHex: '#10B981',
  },
  {
    id: 'sapphire-vip',
    label: 'Zafiro VIP',
    suit: '#2563EB',
    suitShadow: '#1E40AF',
    shirt: '#EFF6FF',
    hatOrTie: '#FACC15',
    hair: '#292524',
    skin: '#E0AC82',
    swatchHex: '#3B82F6',
  },
  {
    id: 'amethyst-high',
    label: 'Amatista',
    suit: '#7C3AED',
    suitShadow: '#5B21B6',
    shirt: '#F5F3FF',
    hatOrTie: '#FBBF24',
    hair: '#1C1917',
    skin: '#FCD5B5',
    swatchHex: '#8B5CF6',
  },
  {
    id: 'celeste-argentino',
    label: 'Celeste',
    suit: '#0284C7',
    suitShadow: '#075985',
    shirt: '#FFFFFF',
    hatOrTie: '#FDE047',
    hair: '#2B1B12',
    skin: '#F2C09B',
    swatchHex: '#38BDF8',
  },
  {
    id: 'ivory-tux',
    label: 'Smokin Marfil',
    suit: '#E2E8F0',
    suitShadow: '#94A3B8',
    shirt: '#0F172A',
    hatOrTie: '#DC2626',
    hair: '#431407',
    skin: '#D99B72',
    swatchHex: '#F1F5F9',
  },
  {
    id: 'coral-sunset',
    label: 'Coral',
    suit: '#EA580C',
    suitShadow: '#9A3412',
    shirt: '#FFF7ED',
    hatOrTie: '#FDE047',
    hair: '#1C1917',
    skin: '#FCD5B5',
    swatchHex: '#F97316',
  },
];

export interface RoomSettings {
  roomCode: string;
  startingMoney: number;
  victoryGoal: number;
  maxDebt: number;
  repaymentPercentage: number;
  graceRounds: number;
}

export interface PlayerState {
  id: string;
  name: string;
  colorId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: Direction;
  walkFrame: number;
  isMoving: boolean;
  balance: number;
  debt: number;
  roundsWithoutPayment: number;
  status: PlayerStatus;
  totalWins: number;
  totalLoansTaken: number;
  isBeingEscorted: boolean;
  hasLeftFloor: boolean;
  nearbyStationId: StationId | null;
  activeStationId: StationId | null;
  currentSessionId: string | null;
  isLocal?: boolean;
  lastActiveAt: number;
}

export interface PlayerSyncSnapshot {
  id: string;
  name: string;
  colorId: string;
  balance: number;
  debt: number;
  roundsWithoutPayment: number;
  status: PlayerStatus;
  totalWins: number;
  totalLoansTaken: number;
  nearbyStationId: StationId | null;
  activeStationId: StationId | null;
  currentSessionId: string | null;
}

export interface GuardEscortState {
  id: string;
  targetPlayerId: string;
  x: number;
  y: number;
  dir: Direction;
  walkFrame: number;
  phase: 'approaching' | 'dialogue' | 'escorting' | 'done';
  dialogueTimer: number;
  speechText: string;
}

export interface CoinParticle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  label?: string;
  colorHex?: string;
}

// Network messages (Controller -> Host)
export type ClientToHostMessage =
  | {
      type: 'JOIN';
      playerId: string;
      name: string;
      colorId: string;
    }
  | {
      type: 'INPUT';
      playerId: string;
      vx: number;
      vy: number;
    }
  | {
      type: 'ACTION';
      playerId: string;
      button: 'A' | 'B';
    }
  | {
      type: 'GAME_ACTION';
      playerId: string;
      stationId: StationId;
      sessionId?: string;
      payload: MinigameActionPayload;
    }
  | {
      type: 'REQUEST_LOAN';
      playerId: string;
      amount: number;
    }
  | {
      type: 'PAY_DEBT';
      playerId: string;
      amount: number;
    }
  | {
      type: 'OPEN_CASHIER';
      playerId: string;
    }
  | {
      type: 'PING';
      playerId: string;
      ts: number;
    }
  | {
      type: 'LEAVE';
      playerId: string;
    };

// Network messages (Host -> Controller)
export type HostToClientMessage =
  | {
      type: 'WELCOME';
      roomCode: string;
      settings: RoomSettings;
      player: PlayerSyncSnapshot;
      activeSessions: Record<string, GameSession>;
    }
  | {
      type: 'STATE_SYNC';
      roomCode: string;
      settings: RoomSettings;
      players: PlayerSyncSnapshot[];
      stationOccupants: Record<StationId, string[]>;
      activeSessions: Record<string, GameSession>;
      notification?: {
        targetPlayerId?: string;
        text: string;
        tone: 'info' | 'gold' | 'alert';
      };
    }
  | {
      type: 'PRIVATE_HAND';
      stationId: 'poker' | 'truco';
      sessionId?: string;
      pokerCards?: PlayingCard[];
      trucoCards?: SpanishCard[];
      envidoScore?: number;
    }
  | {
      type: 'PONG';
      ts: number;
    }
  | {
      type: 'ROOM_CLOSED';
    };
