import { StationId } from '../types/casino';

export interface StationDefinition {
  id: StationId;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  minBetLabel: string;
  accentColor: string;
  badgeCode: string;
  maxPlayers: number;
  /** Logical tile coordinates & footprint (in 16px tiles) */
  tileX: number;
  tileY: number;
  tileW: number;
  tileH: number;
  /** Collision box inset so players can walk right up to the felt edge */
  interactPaddingPx: number;
}

export type StationEnterHandler = (playerId: string, stationId: StationId) => void;

export const CASINO_STATIONS: StationDefinition[] = [
  {
    id: 'slots',
    name: 'Tragamonedas',
    shortName: 'Slots',
    subtitle: 'Máquinas 777 Imperial',
    description: 'Tira de la palanca dorada y alinea tres coronas o sietes de la suerte.',
    minBetLabel: 'Apuesta desde $25',
    accentColor: '#F59E0B',
    badgeCode: '777',
    maxPlayers: 6,
    tileX: 3,
    tileY: 4,
    tileW: 7,
    tileH: 3,
    interactPaddingPx: 22,
  },
  {
    id: 'high_low',
    name: 'Carta Mayor o Menor',
    shortName: 'Mayor/Menor',
    subtitle: 'Duelo Rápido de Naipes',
    description: 'Predice si la siguiente carta del mazo será mayor o menor para multiplicar tu pozo.',
    minBetLabel: 'Apuesta desde $50',
    accentColor: '#EF4444',
    badgeCode: 'A/K',
    maxPlayers: 6,
    tileX: 13,
    tileY: 4,
    tileW: 6,
    tileH: 4,
    interactPaddingPx: 22,
  },
  {
    id: 'blackjack',
    name: 'Blackjack',
    shortName: 'Blackjack',
    subtitle: 'Mesa Clásica 21',
    description: 'Enfrenta al crupier intentando sumar 21 sin pasarte.',
    minBetLabel: 'Apuesta desde $100',
    accentColor: '#10B981',
    badgeCode: '21',
    maxPlayers: 4,
    tileX: 23,
    tileY: 4,
    tileW: 7,
    tileH: 4,
    interactPaddingPx: 22,
  },
  {
    id: 'cashier',
    name: 'Cajero / Préstamos',
    shortName: 'Cajero',
    subtitle: 'Ventanilla de Crédito',
    description: 'Solicita fichas de emergencia, consulta tu balance o devuelve préstamos.',
    minBetLabel: 'Crédito hasta $1.000',
    accentColor: '#FACC15',
    badgeCode: '$$$',
    maxPlayers: 4,
    tileX: 34,
    tileY: 3,
    tileW: 8,
    tileH: 3,
    interactPaddingPx: 24,
  },
  {
    id: 'roulette',
    name: 'Ruleta',
    shortName: 'Ruleta',
    subtitle: 'Ruleta Europea Real',
    description: 'Apuesta a plenos, docenas, rojo o negro mientras gira la bola dorada.',
    minBetLabel: 'Apuesta desde $50',
    accentColor: '#E11D48',
    badgeCode: '0-36',
    maxPlayers: 8,
    tileX: 4,
    tileY: 14,
    tileW: 8,
    tileH: 5,
    interactPaddingPx: 22,
  },
  {
    id: 'horse_racing',
    name: 'Carrera de Caballos',
    shortName: 'Caballos',
    subtitle: 'Hipódromo Pixel Turf',
    description: 'Elige tu pura sangre favorito y alienta en vivo por la recta final.',
    minBetLabel: 'Apuesta desde $100',
    accentColor: '#38BDF8',
    badgeCode: 'TURF',
    maxPlayers: 8,
    tileX: 16,
    tileY: 14,
    tileW: 11,
    tileH: 4,
    interactPaddingPx: 22,
  },
  {
    id: 'poker',
    name: 'Mesa de Póker',
    shortName: 'Póker',
    subtitle: 'Texas Hold’em VIP',
    description: 'Cartas ocultas en tu celular, apuestas en la mesa y faroles de alto vuelo.',
    minBetLabel: 'Ciegas $50 / $100',
    accentColor: '#34D399',
    badgeCode: 'HOLD',
    maxPlayers: 6,
    tileX: 31,
    tileY: 10,
    tileW: 9,
    tileH: 5,
    interactPaddingPx: 22,
  },
  {
    id: 'truco',
    name: 'Mesa de Truco Argentino',
    shortName: 'Truco',
    subtitle: 'Envido, Flor y Truco',
    description: 'Baraja española, señas en secreto desde el celular y mate sobre el paño.',
    minBetLabel: 'Por puntos o $200',
    accentColor: '#60A5FA',
    badgeCode: '1♠',
    maxPlayers: 4,
    tileX: 31,
    tileY: 18,
    tileW: 9,
    tileH: 5,
    interactPaddingPx: 22,
  },
];

/**
 * Modular GameRegistry ready to connect full minigame modules in future iterations.
 * Handles station definitions, occupancy tracking, and onEnterStation / onExitStation hooks.
 */
class CasinoGameRegistry {
  private stations: Map<StationId, StationDefinition> = new Map();
  private occupants: Map<StationId, Set<string>> = new Map();
  private enterListeners: Set<StationEnterHandler> = new Set();
  private exitListeners: Set<StationEnterHandler> = new Set();

  constructor(initialStations: StationDefinition[]) {
    for (const station of initialStations) {
      this.stations.set(station.id, station);
      this.occupants.set(station.id, new Set());
    }
  }

  getAllStations(): StationDefinition[] {
    return Array.from(this.stations.values());
  }

  getStation(id: StationId): StationDefinition | undefined {
    return this.stations.get(id);
  }

  getOccupants(id: StationId): string[] {
    return Array.from(this.occupants.get(id) ?? []);
  }

  getAllOccupantsSnapshot(): Record<StationId, string[]> {
    const record = {} as Record<StationId, string[]>;
    for (const [id, set] of this.occupants.entries()) {
      record[id] = Array.from(set);
    }
    return record;
  }

  onEnterStation(playerId: string, stationId: StationId): boolean {
    const station = this.stations.get(stationId);
    if (!station) return false;

    // Remove player from any previously occupied station first
    this.removePlayerFromAll(playerId);

    const set = this.occupants.get(stationId);
    if (!set) return false;
    if (set.size >= station.maxPlayers && !set.has(playerId)) {
      return false;
    }

    set.add(playerId);
    for (const listener of this.enterListeners) {
      listener(playerId, stationId);
    }
    return true;
  }

  onExitStation(playerId: string, stationId?: StationId): void {
    if (stationId) {
      const set = this.occupants.get(stationId);
      if (set?.delete(playerId)) {
        for (const listener of this.exitListeners) {
          listener(playerId, stationId);
        }
      }
      return;
    }
    this.removePlayerFromAll(playerId);
  }

  removePlayerFromAll(playerId: string): void {
    for (const [id, set] of this.occupants.entries()) {
      if (set.delete(playerId)) {
        for (const listener of this.exitListeners) {
          listener(playerId, id);
        }
      }
    }
  }

  clearAllOccupants(): void {
    for (const set of this.occupants.values()) {
      set.clear();
    }
  }

  subscribeEnter(handler: StationEnterHandler): () => void {
    this.enterListeners.add(handler);
    return () => this.enterListeners.delete(handler);
  }

  subscribeExit(handler: StationEnterHandler): () => void {
    this.exitListeners.add(handler);
    return () => this.exitListeners.delete(handler);
  }
}

export function getStationDisplayMode(
  stationId: StationId
): 'tv_table' | 'mobile_arcade' | 'cashier' {
  if (stationId === 'cashier') return 'cashier';
  if (stationId === 'slots' || stationId === 'high_low') return 'mobile_arcade';
  return 'tv_table';
}

export const GameRegistry = new CasinoGameRegistry(CASINO_STATIONS);
