import Peer, { DataConnection } from 'peerjs';
import { ClientToHostMessage, HostToClientMessage } from '../types/casino';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export function getPeerIdForRoom(roomCode: string): string {
  return `royal-pixel-casino-${roomCode.trim().toUpperCase()}`;
}

export function getPlayerIdForTab(): string {
  const storageKey = 'rpc_player_id';
  let existing = sessionStorage.getItem(storageKey);
  if (!existing) {
    existing = `p_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(storageKey, existing);
  }
  return existing;
}

const PEER_CONFIG = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

export interface HostBridgeCallbacks {
  onClientMessage: (msg: ClientToHostMessage, transport: 'peerjs' | 'broadcast') => void;
  onPeerReady?: () => void;
  onPeerError?: (errMessage: string) => void;
}

/**
 * Host-side real-time transport combining PeerJS (WebRTC P2P for phones)
 * and BroadcastChannel (zero-latency fallback for local multi-tab testing).
 */
export class HostRealtimeServer {
  private roomCode: string;
  private peer: Peer | null = null;
  private connections = new Set<DataConnection>();
  private playerConnections = new Map<string, DataConnection>();
  private broadcastChannel: BroadcastChannel | null = null;
  private callbacks: HostBridgeCallbacks;
  private destroyed = false;

  constructor(roomCode: string, callbacks: HostBridgeCallbacks) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.callbacks = callbacks;
    this.initBroadcastChannel();
    this.initPeer();
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(`rpc-casino-${this.roomCode}`);
    ch.onmessage = (event) => {
      const payload = event.data as { from?: string; msg?: ClientToHostMessage };
      if (payload?.from === 'client' && payload.msg) {
        this.callbacks.onClientMessage(payload.msg, 'broadcast');
      }
    };
    this.broadcastChannel = ch;
  }

  private initPeer(): void {
    try {
      const peerId = getPeerIdForRoom(this.roomCode);
      const peer = new Peer(peerId, PEER_CONFIG);
      this.peer = peer;

      peer.on('open', () => {
        if (!this.destroyed) {
          this.callbacks.onPeerReady?.();
        }
      });

      peer.on('connection', (conn) => {
        this.connections.add(conn);

        conn.on('data', (raw) => {
          const msg = raw as ClientToHostMessage;
          if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
          if ('playerId' in msg && msg.playerId) {
            this.playerConnections.set(msg.playerId, conn);
          }
          this.callbacks.onClientMessage(msg, 'peerjs');
        });

        conn.on('close', () => {
          this.connections.delete(conn);
          for (const [pid, mapped] of this.playerConnections.entries()) {
            if (mapped === conn) {
              this.playerConnections.delete(pid);
              this.callbacks.onClientMessage({ type: 'LEAVE', playerId: pid }, 'peerjs');
            }
          }
        });

        conn.on('error', () => {
          this.connections.delete(conn);
        });
      });

      peer.on('error', (err) => {
        if (!this.destroyed) {
          this.callbacks.onPeerError?.(err.message || 'Error de conexión PeerJS');
        }
      });
    } catch {
      this.callbacks.onPeerError?.('WebRTC no disponible; usando canal local.');
    }
  }

  sendToPlayer(playerId: string, msg: HostToClientMessage): void {
    const conn = this.playerConnections.get(playerId);
    if (conn && conn.open) {
      try {
        conn.send(msg);
      } catch {
        // Ignore transient send error
      }
    }
    this.broadcastChannel?.postMessage({ from: 'host', targetPlayerId: playerId, msg });
  }

  broadcast(msg: HostToClientMessage): void {
    for (const conn of this.connections) {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore transient send error
        }
      }
    }
    this.broadcastChannel?.postMessage({ from: 'host', msg });
  }

  destroy(): void {
    this.destroyed = true;
    this.broadcast({ type: 'ROOM_CLOSED' });
    for (const conn of this.connections) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    this.playerConnections.clear();
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
    try {
      this.broadcastChannel?.close();
    } catch {
      // ignore
    }
    this.broadcastChannel = null;
  }
}

export type TransportState = 'connecting' | 'connected-p2p' | 'connected-local' | 'disconnected';

export interface ClientBridgeCallbacks {
  onHostMessage: (msg: HostToClientMessage) => void;
  onTransportChange: (state: TransportState) => void;
}

/**
 * Controller-side connector supporting PeerJS (mobile over internet/LAN)
 * and BroadcastChannel (instant local tab fallback in preview).
 */
export class ClientRealtimeConnector {
  private roomCode: string;
  private playerId: string;
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private callbacks: ClientBridgeCallbacks;
  private destroyed = false;
  private hasReceivedHostReply = false;
  private joinPayload: { name: string; colorId: string } | null = null;
  private retryTimer: number | null = null;

  constructor(roomCode: string, playerId: string, callbacks: ClientBridgeCallbacks) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.playerId = playerId;
    this.callbacks = callbacks;

    this.initBroadcastChannel();
    this.initPeer();
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(`rpc-casino-${this.roomCode}`);
    ch.onmessage = (event) => {
      const payload = event.data as {
        from?: string;
        targetPlayerId?: string;
        msg?: HostToClientMessage;
      };
      if (payload?.from !== 'host' || !payload.msg) return;
      if (payload.targetPlayerId && payload.targetPlayerId !== this.playerId) return;

      if (!this.hasReceivedHostReply) {
        this.hasReceivedHostReply = true;
        if (!this.conn?.open) {
          this.callbacks.onTransportChange('connected-local');
        }
      }
      this.callbacks.onHostMessage(payload.msg);
    };
    this.broadcastChannel = ch;
  }

  private initPeer(): void {
    try {
      const peer = new Peer(PEER_CONFIG);
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed) return;
        this.connectToHost();
      });

      peer.on('error', () => {
        if (!this.destroyed && !this.hasReceivedHostReply) {
          this.scheduleReconnect();
        }
      });
    } catch {
      // Rely on BroadcastChannel fallback
    }
  }

  private connectToHost(): void {
    if (!this.peer || this.destroyed) return;
    const hostPeerId = getPeerIdForRoom(this.roomCode);
    const conn = this.peer.connect(hostPeerId, { reliable: true });
    this.conn = conn;

    conn.on('open', () => {
      if (this.destroyed) return;
      this.hasReceivedHostReply = true;
      this.callbacks.onTransportChange('connected-p2p');
      if (this.joinPayload) {
        this.send({
          type: 'JOIN',
          playerId: this.playerId,
          name: this.joinPayload.name,
          colorId: this.joinPayload.colorId,
        });
      }
    });

    conn.on('data', (raw) => {
      const msg = raw as HostToClientMessage;
      if (msg && typeof msg === 'object' && 'type' in msg) {
        this.hasReceivedHostReply = true;
        this.callbacks.onHostMessage(msg);
      }
    });

    conn.on('close', () => {
      if (!this.destroyed) {
        this.callbacks.onTransportChange(
          this.broadcastChannel ? 'connecting' : 'disconnected'
        );
        this.scheduleReconnect();
      }
    });

    conn.on('error', () => {
      if (!this.destroyed) {
        this.scheduleReconnect();
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.retryTimer !== null || this.destroyed) return;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      if (!this.destroyed && (!this.conn || !this.conn.open)) {
        this.connectToHost();
      }
    }, 2500);
  }

  join(name: string, colorId: string): void {
    this.joinPayload = { name, colorId };
    this.send({
      type: 'JOIN',
      playerId: this.playerId,
      name,
      colorId,
    });
  }

  send(msg: ClientToHostMessage): void {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // Fallback to BroadcastChannel
      }
    }
    this.broadcastChannel?.postMessage({ from: 'client', msg });
  }

  destroy(): void {
    this.destroyed = true;
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.send({ type: 'LEAVE', playerId: this.playerId });
    try {
      this.conn?.close();
    } catch {
      // ignore
    }
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    try {
      this.broadcastChannel?.close();
    } catch {
      // ignore
    }
    this.conn = null;
    this.peer = null;
    this.broadcastChannel = null;
  }
}
