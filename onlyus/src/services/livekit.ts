import { Capacitor } from '@capacitor/core';
import { createLocalAudioTrack, LocalVideoTrack, RemoteTrack, Room, RoomEvent, Track } from 'livekit-client';
import { supabase } from '@/lib/supabase';
import type { CallKind } from '@/types/models';

const FALLBACK_WEB_ORIGIN = 'https://onlyus-nu.vercel.app';

export interface LiveKitConfig {
  url: string | null;
  tokenEndpoint: string | null;
  configured: boolean;
}

export interface LiveKitRoomStatus {
  mode: 'simulated' | 'livekit';
  roomName: string;
  connectionState: 'disconnected' | 'connecting' | 'connected';
  micActive?: boolean;
  error?: string;
}

export interface LiveKitConnectCallbacks {
  onRemoteVideo?: (el: HTMLMediaElement | null) => void;
  onLocalStream?: (stream: MediaStream | null) => void;
  onAudioPlaybackChanged?: (canPlayback: boolean) => void;
  onError?: (message: string) => void;
}

export function getLiveKitConfig(): LiveKitConfig {
  const url = (import.meta.env.VITE_LIVEKIT_URL as string | undefined) || null;
  const tokenEndpoint =
    (import.meta.env.VITE_LIVEKIT_TOKEN_ENDPOINT as string | undefined) ||
    (url ? '/api/livekit-token' : null);
  return {
    url,
    tokenEndpoint,
    configured: Boolean(url && tokenEndpoint),
  };
}

async function fetchLiveKitToken(
  tokenEndpoint: string,
  roomName: string,
  identity: string
): Promise<{ token?: string; url?: string } | null> {
  if (supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        const { data, error } = await supabase.functions.invoke('livekit-token', {
          method: 'POST',
          body: { room: roomName, identity },
        });
        if (!error && data?.token) {
          return { token: String(data.token), url: data.url ? String(data.url) : undefined };
        }
      }
    } catch {
      // Fallback to Vercel /api/livekit-token endpoint
    }
  }

  try {
    const resolvedEndpoint =
      tokenEndpoint.startsWith('/') && Capacitor.isNativePlatform()
        ? `${FALLBACK_WEB_ORIGIN}${tokenEndpoint}`
        : tokenEndpoint;
    const res = await fetch(
      `${resolvedEndpoint}?room=${encodeURIComponent(roomName)}&identity=${encodeURIComponent(identity)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string; url?: string };
    return data?.token ? data : null;
  } catch {
    return null;
  }
}

/**
 * Real LiveKit HD calling adapter using `livekit-client` + Edge Function / `/api/livekit-token`.
 */
export class LiveKitCallAdapter {
  private roomName: string;
  private room: Room | null = null;
  private state: LiveKitRoomStatus['connectionState'] = 'disconnected';
  private attachedEls: HTMLMediaElement[] = [];
  private remoteAudioEls: HTMLAudioElement[] = [];
  private speakerEnabled = true;
  private audioCb: ((canPlayback: boolean) => void) | undefined;
  private disposed = false;

  constructor(roomName = 'onlyus-private-room') {
    this.roomName = roomName;
  }

  getStatus(): LiveKitRoomStatus {
    const { configured } = getLiveKitConfig();
    return {
      mode: configured ? 'livekit' : 'simulated',
      roomName: this.roomName,
      connectionState: this.state,
      micActive: Boolean(this.room?.localParticipant.audioTrackPublications.size),
    };
  }

  private attachRemoteTrack(
    track: RemoteTrack,
    onRemoteVideo?: (el: HTMLMediaElement | null) => void
  ): void {
    const el = track.attach();
    (el as HTMLMediaElement & { playsInline: boolean }).playsInline = true;
    el.autoplay = true;
    this.attachedEls.push(el);

    if (track.kind === Track.Kind.Video) {
      el.muted = true;
      onRemoteVideo?.(el);
      void el.play().catch(() => {});
      return;
    }

    if (track.kind === Track.Kind.Audio && el instanceof HTMLAudioElement) {
      el.muted = !this.speakerEnabled;
      el.volume = this.speakerEnabled ? 1 : 0.25;
      el.className = 'sr-only pointer-events-none';
      document.body.appendChild(el);
      this.remoteAudioEls.push(el);
      void el.play().catch(() => {
        this.audioCb?.(false);
      });
    }
  }

  private buildLocalMediaStream(room: Room): MediaStream | null {
    const tracks: MediaStreamTrack[] = [];
    for (const pub of room.localParticipant.trackPublications.values()) {
      if (pub.track?.mediaStreamTrack) {
        tracks.push(pub.track.mediaStreamTrack);
      }
    }
    return tracks.length > 0 ? new MediaStream(tracks) : null;
  }

  async connect(
    kind: CallKind,
    identity: string,
    onRemoteVideoOrCallbacks?: ((el: HTMLMediaElement | null) => void) | LiveKitConnectCallbacks
  ): Promise<LiveKitRoomStatus> {
    const callbacks: LiveKitConnectCallbacks =
      typeof onRemoteVideoOrCallbacks === 'function'
        ? { onRemoteVideo: onRemoteVideoOrCallbacks }
        : onRemoteVideoOrCallbacks || {};

    this.audioCb = callbacks.onAudioPlaybackChanged;

    const cfg = getLiveKitConfig();
    if (!cfg.configured || !cfg.url || !cfg.tokenEndpoint) {
      this.state = 'disconnected';
      return { mode: 'simulated', roomName: this.roomName, connectionState: 'disconnected' };
    }

    this.state = 'connecting';
    this.disposed = false;
    try {
      const data = await fetchLiveKitToken(cfg.tokenEndpoint, this.roomName, identity);
      if (this.disposed) {
        this.state = 'disconnected';
        return { mode: 'livekit', roomName: this.roomName, connectionState: 'disconnected' };
      }
      if (!data?.token) {
        throw new Error('Could not obtain LiveKit call token');
      }

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
      });
      this.room = room;

      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (this.disposed) return;
        this.attachRemoteTrack(track, callbacks.onRemoteVideo);
        if (track.kind === Track.Kind.Audio) {
          void room
            .startAudio()
            .then(() => callbacks.onAudioPlaybackChanged?.(room.canPlaybackAudio))
            .catch(() => {});
        }
      });

      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        const detached = track.detach();
        detached.forEach((el) => {
          this.remoteAudioEls = this.remoteAudioEls.filter((a) => a !== el);
          this.attachedEls = this.attachedEls.filter((x) => x !== el);
          el.remove();
        });
        if (track.kind === Track.Kind.Video) callbacks.onRemoteVideo?.(null);
      });

      room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
        callbacks.onAudioPlaybackChanged?.(room.canPlaybackAudio);
      });

      room.on(RoomEvent.LocalTrackPublished, () => {
        callbacks.onLocalStream?.(this.buildLocalMediaStream(room));
      });

      await room.connect(data.url || cfg.url, data.token);
      if (this.disposed) {
        void room.disconnect();
        this.room = null;
        this.state = 'disconnected';
        return { mode: 'livekit', roomName: this.roomName, connectionState: 'disconnected' };
      }

      for (const participant of room.remoteParticipants.values()) {
        for (const pub of participant.trackPublications.values()) {
          if (pub.isSubscribed && pub.track) {
            this.attachRemoteTrack(pub.track as RemoteTrack, callbacks.onRemoteVideo);
          }
        }
      }

      await room.startAudio().catch(() => {});
      callbacks.onAudioPlaybackChanged?.(room.canPlaybackAudio);

      let micActive = false;
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
        micActive = room.localParticipant.audioTrackPublications.size > 0;
      } catch {
        micActive = false;
      }

      if (!micActive) {
        try {
          const fallbackTrack = await createLocalAudioTrack();
          await room.localParticipant.publishTrack(fallbackTrack);
          micActive = true;
        } catch (micErr) {
          callbacks.onError?.(
            micErr instanceof Error ? `Mic unavailable: ${micErr.message}` : 'Microphone permission denied.'
          );
        }
      }

      if (kind === 'video') {
        try {
          await room.localParticipant.setCameraEnabled(true);
        } catch {
          // Camera permission may be denied; keep voice active
        }
      }

      callbacks.onLocalStream?.(this.buildLocalMediaStream(room));
      this.state = 'connected';
      return {
        mode: 'livekit',
        roomName: this.roomName,
        connectionState: 'connected',
        micActive,
      };
    } catch (err) {
      this.state = 'disconnected';
      return {
        mode: 'livekit',
        roomName: this.roomName,
        connectionState: 'disconnected',
        error: err instanceof Error ? err.message : 'LiveKit connection failed',
      };
    }
  }

  async unlockAudio(): Promise<boolean> {
    if (!this.room) return true;
    try {
      await this.room.startAudio();
    } catch {
      // ignore autoplay error
    }
    for (const el of this.remoteAudioEls) {
      el.muted = !this.speakerEnabled;
      el.volume = this.speakerEnabled ? 1 : 0.25;
      void el.play().catch(() => {});
    }
    const ok = this.room.canPlaybackAudio;
    this.audioCb?.(ok);
    return ok;
  }

  setSpeakerEnabled(enabled: boolean): void {
    this.speakerEnabled = enabled;
    for (const el of this.remoteAudioEls) {
      el.muted = !enabled;
      el.volume = enabled ? 1 : 0.25;
      if (enabled && el.paused) {
        void el.play().catch(() => {});
      }
    }
  }

  async switchCamera(facingMode: 'user' | 'environment'): Promise<void> {
    const camPub = this.room?.localParticipant.getTrackPublication(Track.Source.Camera);
    const track = camPub?.track;
    if (track instanceof LocalVideoTrack) {
      await track.restartTrack({ facingMode }).catch(() => {});
    }
  }

  setMicMuted(muted: boolean): void {
    void this.room?.localParticipant.setMicrophoneEnabled(!muted);
  }

  setCamEnabled(enabled: boolean): void {
    void this.room?.localParticipant.setCameraEnabled(enabled);
  }

  disconnect(): void {
    this.disposed = true;
    this.attachedEls.forEach((el) => el.remove());
    this.attachedEls = [];
    this.remoteAudioEls = [];
    void this.room?.disconnect();
    this.room = null;
    this.state = 'disconnected';
  }
}
