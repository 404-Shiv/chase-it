import Peer, { type DataConnection } from 'peerjs'

export type SyncStatus = 'connecting' | 'connected' | 'local-only' | 'disconnected'

export interface RoomSyncEnvelope {
  type: string
  _mid?: string
  [key: string]: unknown
}

export interface RoomSyncHandle {
  send: (msg: RoomSyncEnvelope) => void
  destroy: () => void
}

interface CreateRoomSyncOptions {
  namespace: 'room' | 'dual'
  roomCode: string
  isHost: boolean
  onMessage: (msg: RoomSyncEnvelope) => void
  onStatus?: (status: SyncStatus) => void
  onPeerCount?: (count: number) => void
}

function sanitizePeerId(namespace: string, code: string): string {
  const clean = code.toLowerCase().replace(/[^a-z0-9]/g, '') || 'default'
  return `chaseit-v2-${namespace}-${clean}`
}

function makeMsgId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Cross-device multiplayer sync powered by PeerJS (WebRTC) with instant
 * BroadcastChannel fallback for same-device multi-tab sessions.
 *
 * - Zero backend / env configuration required — works directly on Vercel.
 * - Host listens on a deterministic peer ID derived from namespace + roomCode.
 * - Guests automatically connect & retry if the host arrives slightly later.
 * - Messages are deduplicated by `_mid` so hybrid WebRTC + BroadcastChannel
 *   delivery never double-fires handlers.
 */
export function createRoomSync({
  namespace,
  roomCode,
  isHost,
  onMessage,
  onStatus,
  onPeerCount,
}: CreateRoomSyncOptions): RoomSyncHandle {
  const channelId = sanitizePeerId(namespace, roomCode)
  let destroyed = false
  let bc: BroadcastChannel | null = null
  let peer: Peer | null = null
  let guestConn: DataConnection | null = null
  let retryTimer = 0
  const hostConns = new Map<string, DataConnection>()
  const seenIds: string[] = []
  const seenSet = new Set<string>()

  const markSeen = (id?: string): boolean => {
    if (!id) return false
    if (seenSet.has(id)) return true
    seenSet.add(id)
    seenIds.push(id)
    if (seenIds.length > 160) {
      const oldest = seenIds.shift()
      if (oldest) seenSet.delete(oldest)
    }
    return false
  }

  const handleIncoming = (raw: unknown) => {
    if (destroyed || !raw || typeof raw !== 'object') return
    const msg = raw as RoomSyncEnvelope
    if (typeof msg.type !== 'string') return
    if (markSeen(msg._mid)) return
    onMessage(msg)
  }

  const reportHostCount = () => {
    if (!isHost) return
    let open = 0
    hostConns.forEach((c) => {
      if (c.open) open += 1
    })
    onPeerCount?.(open)
  }

  const setStatus = (s: SyncStatus) => {
    if (!destroyed) onStatus?.(s)
  }

  // 1. Same-browser BroadcastChannel (instant latency for multi-tab testing)
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(channelId)
      bc.onmessage = (ev) => handleIncoming(ev.data)
    } catch {
      bc = null
    }
  }

  // 2. Cross-device WebRTC via PeerJS
  setStatus('connecting')
  try {
    const peerConfig = {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:global.stun.twilio.com:3478' },
        ],
      },
    }
    peer = isHost
      ? new Peer(channelId, peerConfig)
      : new Peer(peerConfig)

    const connectGuestToHost = () => {
      if (destroyed || isHost || !peer || peer.destroyed || !peer.open) return
      if (guestConn && guestConn.open) return

      const conn = peer.connect(channelId, { reliable: true })
      guestConn = conn

      conn.on('open', () => {
        if (destroyed) return
        setStatus('connected')
        onPeerCount?.(1)
        // Re-announce presence whenever WebRTC channel stabilizes
        handleLocalOpenHook?.()
      })

      conn.on('data', (data) => handleIncoming(data))

      conn.on('close', () => {
        if (destroyed) return
        setStatus('disconnected')
        onPeerCount?.(0)
        window.clearTimeout(retryTimer)
        retryTimer = window.setTimeout(connectGuestToHost, 2200)
      })

      conn.on('error', () => {
        if (destroyed) return
        setStatus('local-only')
        window.clearTimeout(retryTimer)
        retryTimer = window.setTimeout(connectGuestToHost, 2600)
      })
    }

    let handleLocalOpenHook: (() => void) | null = () => {
      // Notify consumer that transport is ready so guest can send JOIN
      onMessage({ type: '__SYNC_READY__' })
    }

    peer.on('open', () => {
      if (destroyed) return
      if (isHost) {
        setStatus('connected')
        onMessage({ type: '__SYNC_READY__' })
      } else {
        connectGuestToHost()
      }
    })

    if (isHost) {
      peer.on('connection', (conn) => {
        if (destroyed) {
          conn.close()
          return
        }
        hostConns.set(conn.peer, conn)
        conn.on('open', () => {
          reportHostCount()
          setStatus('connected')
        })
        conn.on('data', (data) => handleIncoming(data))
        conn.on('close', () => {
          hostConns.delete(conn.peer)
          reportHostCount()
        })
        conn.on('error', () => {
          hostConns.delete(conn.peer)
          reportHostCount()
        })
      })
    }

    peer.on('error', (err) => {
      if (destroyed) return
      // If another tab already owns the host peer ID, stay alive on BroadcastChannel
      const errType = (err as { type?: string } | undefined)?.type
      if (errType === 'unavailable-id' || errType === 'network' || errType === 'server-error') {
        setStatus('local-only')
      } else if (errType === 'peer-unavailable' && !isHost) {
        setStatus('connecting')
        window.clearTimeout(retryTimer)
        retryTimer = window.setTimeout(connectGuestToHost, 2200)
      } else {
        setStatus('local-only')
      }
    })

    peer.on('disconnected', () => {
      if (destroyed || !peer || peer.destroyed) return
      setStatus('connecting')
      try {
        peer.reconnect()
      } catch {
        setStatus('local-only')
      }
    })

    // Fire fallback ready hook briefly in case PeerJS signaling is slow on same-device tabs
    window.setTimeout(() => {
      if (!destroyed && handleLocalOpenHook) {
        onMessage({ type: '__SYNC_READY__' })
      }
    }, 350)

    return {
      send(msg: RoomSyncEnvelope) {
        if (destroyed) return
        const payload: RoomSyncEnvelope = { ...msg, _mid: msg._mid || makeMsgId() }
        markSeen(payload._mid)

        try {
          bc?.postMessage(payload)
        } catch {
          // Ignore closed channel
        }

        if (isHost) {
          hostConns.forEach((conn) => {
            if (conn.open) {
              try {
                conn.send(payload)
              } catch {
                // Ignore broken peer
              }
            }
          })
        } else if (guestConn && guestConn.open) {
          try {
            guestConn.send(payload)
          } catch {
            // Ignore broken peer
          }
        }
      },
      destroy() {
        destroyed = true
        handleLocalOpenHook = null
        window.clearTimeout(retryTimer)
        try {
          guestConn?.close()
        } catch {
          // noop
        }
        hostConns.forEach((c) => {
          try {
            c.close()
          } catch {
            // noop
          }
        })
        hostConns.clear()
        try {
          peer?.destroy()
        } catch {
          // noop
        }
        try {
          bc?.close()
        } catch {
          // noop
        }
      },
    }
  } catch {
    setStatus('local-only')
    return {
      send(msg: RoomSyncEnvelope) {
        if (destroyed) return
        const payload: RoomSyncEnvelope = { ...msg, _mid: msg._mid || makeMsgId() }
        markSeen(payload._mid)
        try {
          bc?.postMessage(payload)
        } catch {
          // noop
        }
      },
      destroy() {
        destroyed = true
        try {
          bc?.close()
        } catch {
          // noop
        }
      },
    }
  }
}

export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to textarea copy
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}
