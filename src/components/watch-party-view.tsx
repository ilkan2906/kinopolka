"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  LogOut,
  MonitorUp,
  Play,
  Send,
  Square,
  UsersRound,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

// Realtime-канал и операции с ним есть только при настроенном Supabase.
type Channel = ReturnType<SupabaseClient["channel"]>;
import {
  makeRoomCode,
  normalizeRoomCode,
  partyChannelName,
  type PartyChatMessage,
  type PartyMember,
} from "@/lib/watch-party";
import { cn, relativeTime } from "@/lib/utils";
import { Button } from "./ui";

interface Props {
  userId: string;
  userName: string;
  userColor: string;
  initialCode?: string;
  onInitialCodeUsed?: () => void;
}

interface RtcSignal {
  from: string;
  to: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export function WatchPartyView({
  userId,
  userName,
  userColor,
  initialCode,
  onInitialCodeUsed,
}: Props) {
  const [code, setCode] = useState(() => normalizeRoomCode(initialCode ?? ""));
  const [joined, setJoined] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const [members, setMembers] = useState<PartyMember[]>([]);
  const [messages, setMessages] = useState<PartyChatMessage[]>([]);
  const [text, setText] = useState("");
  const [sharing, setSharing] = useState(false);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const channelRef = useRef<Channel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  // На каждое соединение (зритель или ведущий) — свой peer-коннект.
  const peersRef = useRef(new Map<string, RTCPeerConnection>());
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Уникальный id присутствия в комнате: пользователь + случайный хвост,
  // чтобы два окна одного человека не перетёрли друг друга.
  const [selfId] = useState(() => `${userId}:${makeRoomCode().toLowerCase()}`);

  // Код из ссылки-приглашения применяем один раз после монтирования.
  useEffect(() => {
    if (!initialCode) return;
    const timer = window.setTimeout(() => {
      setCode(normalizeRoomCode(initialCode));
      onInitialCodeUsed?.();
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cleanupPeers = useCallback(() => {
    for (const pc of peersRef.current.values()) {
      try {
        pc.close();
      } catch {
        // Соединение уже закрыто.
      }
    }
    peersRef.current.clear();
  }, []);

  const leave = useCallback(() => {
    cleanupPeers();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (channelRef.current) {
      if (supabase) void supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    setSharing(false);
    setRemoteStream(null);
    setMembers([]);
    setJoined(false);
    setMessages([]);
  }, [cleanupPeers]);

  useEffect(() => () => leave(), [leave]);

  const sendSignal = useCallback((event: string, payload: RtcSignal) => {
    void channelRef.current?.send({
      type: "broadcast",
      event,
      payload,
    });
  }, []);

  const attachPeer = useCallback(
    (
      peerId: string,
      channel: Channel,
      isHost: boolean,
    ) => {
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });
      peersRef.current.set(peerId, pc);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal("rtc-ice", {
            from: selfId,
            to: peerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) setRemoteStream(stream);
      };

      if (isHost && localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      void channel;
      return pc;
    },
    [selfId, sendSignal],
  );

  const startSharing = useCallback(async () => {
    if (!channelRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      localStreamRef.current = stream;
      setSharing(true);
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        setSharing(false);
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
        void channelRef.current?.send({
          type: "broadcast",
          event: "share-stop",
          payload: { from: selfId },
        });
        cleanupPeers();
      });

      await channelRef.current.send({
        type: "broadcast",
        event: "share-start",
        payload: { from: selfId, name: userName },
      });

      // Предлагаем остальным участникам принять поток.
      for (const member of members) {
        if (member.id === selfId) continue;
        const pc = attachPeer(member.id, channelRef.current, true);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal("rtc-offer", {
          from: selfId,
          to: member.id,
          sdp: offer,
        });
      }
    } catch {
      setError("Не удалось начать показ экрана");
    }
  }, [attachPeer, cleanupPeers, members, selfId, sendSignal, userName]);

  const stopSharing = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setSharing(false);
    cleanupPeers();
    void channelRef.current?.send({
      type: "broadcast",
      event: "share-stop",
      payload: { from: selfId },
    });
  }, [cleanupPeers, selfId]);

  const joinRoom = useCallback(
    (rawCode: string) => {
      const room = normalizeRoomCode(rawCode);
      if (room.length < 4) {
        setError("Код комнаты слишком короткий");
        return;
      }
      if (!supabase) {
        setError("Realtime недоступен");
        return;
      }
      setError("");
      setCode(room);
      setJoined(true);

      const channel = supabase.channel(partyChannelName(room), {
        config: {
          presence: { key: selfId },
          broadcast: { self: false },
        },
      });
      channelRef.current = channel;

      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<
          string,
          { id?: string; name?: string; color?: string; host?: boolean }[]
        >;
        const list: PartyMember[] = [];
        for (const [key, entries] of Object.entries(state)) {
          for (const entry of entries) {
            list.push({
              id: key,
              name: entry.name ?? "Участник",
              color: entry.color ?? "#888",
              host: Boolean(entry.host),
            });
          }
        }
        setMembers(list);
      });

      channel.on("broadcast", { event: "chat" }, ({ payload }) => {
        setMessages((prev) => [
          ...prev.slice(-199),
          payload as PartyChatMessage,
        ]);
      });

      channel.on("broadcast", { event: "share-start" }, async ({ payload }) => {
        const from = (payload as { from?: string }).from;
        if (!from || from === selfId || localStreamRef.current) return;
        // Зритель не создаёт соединение сам — ждёт offer от ведущего.
      });

      channel.on("broadcast", { event: "share-stop" }, ({ payload }) => {
        const from = (payload as { from?: string }).from;
        if (!from || from === selfId) return;
        setRemoteStream(null);
        const pc = peersRef.current.get(from);
        if (pc) {
          pc.close();
          peersRef.current.delete(from);
        }
      });

      channel.on("broadcast", { event: "rtc-offer" }, async ({ payload }) => {
        const data = payload as RtcSignal;
        if (data.to !== selfId || !data.sdp) return;
        const pc = attachPeer(data.from, channel, false);
        await pc.setRemoteDescription(data.sdp);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal("rtc-answer", {
          from: selfId,
          to: data.from,
          sdp: answer,
        });
      });

      channel.on("broadcast", { event: "rtc-answer" }, async ({ payload }) => {
        const data = payload as RtcSignal;
        if (data.to !== selfId || !data.sdp) return;
        const pc = peersRef.current.get(data.from);
        if (!pc) return;
        await pc.setRemoteDescription(data.sdp);
      });

      channel.on("broadcast", { event: "rtc-ice" }, async ({ payload }) => {
        const data = payload as RtcSignal;
        if (data.to !== selfId || !data.candidate) return;
        const pc = peersRef.current.get(data.from);
        if (!pc) return;
        try {
          await pc.addIceCandidate(data.candidate);
        } catch {
          // Кандидат мог прийти раньше описания — не критично.
        }
      });

      void channel.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            name: userName,
            color: userColor,
            host: true,
          });
        }
      });
    },
    [attachPeer, selfId, sendSignal, userColor, userName],
  );

  const copyLink = async () => {
    const link = `${window.location.origin}/?party=${code}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Не удалось скопировать ссылку");
    }
  };

  const sendChat = () => {
    const value = text.trim();
    if (!value || !channelRef.current) return;
    const message: PartyChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      from: selfId,
      name: userName,
      color: userColor,
      text: value.slice(0, 600),
      at: Date.now(),
    };
    void channelRef.current.send({
      type: "broadcast",
      event: "chat",
      payload: message,
    });
    setMessages((prev) => [...prev.slice(-199), message]);
    setText("");
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // ----- Экран приглашения -----
  if (!joined) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <div className="text-center">
          <h2 className="font-display text-[19px] font-semibold text-ink">
            Смотреть вместе
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Создайте комнату, покажите экран с фильмом — друзья увидят его у
            себя и смогут обсудить в чате. Видео идёт напрямую между
            браузерами.
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => joinRoom(makeRoomCode())}>
              <Play className="h-3.5 w-3.5" />
              Создать комнату
            </Button>
            <span className="text-[10.5px] text-faint">или войти по коду</span>
          </div>
          <div className="mt-3 flex gap-1.5">
            <input
              value={joinInput}
              onChange={(event) => {
                setJoinInput(event.target.value);
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  joinRoom(joinInput);
                }
              }}
              placeholder="Код или ссылка-приглашение"
              className="field flex-1 bg-surface-2 text-[12px]"
            />
            <Button variant="secondary" onClick={() => joinRoom(joinInput)}>
              Войти
            </Button>
          </div>
          {error && (
            <p className="mt-2 text-[10px] text-negative">{error}</p>
          )}
        </div>
      </div>
    );
  }

  // ----- Комната -----
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 shadow-soft">
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-faint">
              Комната
            </p>
            <p className="font-mono text-[16px] font-semibold tracking-[0.18em] text-ink">
              {code}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => void copyLink()}>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-positive" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Ссылка скопирована" : "Пригласить"}
            </Button>
            {sharing ? (
              <Button size="sm" variant="outline" onClick={stopSharing}>
                <Square className="h-3.5 w-3.5" />
                Остановить показ
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => void startSharing()}>
                <MonitorUp className="h-3.5 w-3.5" />
                Показать экран
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={leave}>
              <LogOut className="h-3.5 w-3.5" />
              Выйти
            </Button>
          </div>
        </div>

        <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-black">
          {remoteStream ? (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-faint">
              <MonitorUp className="h-7 w-7" />
              <p className="text-[12px] font-medium text-muted">
                {sharing
                  ? "Вы показываете экран — друзья видят его у себя"
                  : "Пока никто не показывает экран"}
              </p>
              <p className="max-w-md text-[10.5px] leading-relaxed">
                Ведущий нажимает «Показать экран» и выбирает окно с фильмом
                (Рутюб, Кинопоиск, плеер на диске — что угодно). Остальные
                смотрят поток и обсуждают в чате.
              </p>
            </div>
          )}
        </div>

        {error && <p className="text-[10px] text-negative">{error}</p>}
      </div>

      <div className="flex min-h-[420px] flex-col rounded-2xl border border-line bg-surface shadow-soft">
        <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
          <UsersRound className="h-3.5 w-3.5 text-accent" />
          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
            Участники
          </span>
          <span className="ml-auto text-[10px] text-faint">{members.length}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 border-b border-line px-3.5 py-2.5">
          {members.map((member) => (
            <span
              key={member.id}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10.5px] font-medium",
                member.id === selfId
                  ? "border-accent/40 bg-accent-soft text-ink"
                  : "border-line bg-surface-2 text-muted",
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: member.color }}
              />
              {member.name}
              {member.id === selfId && " (вы)"}
            </span>
          ))}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-3.5 py-3">
          {messages.length === 0 && (
            <p className="text-center text-[10.5px] text-faint">
              Здесь будет чат комнаты.
            </p>
          )}
          {messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "max-w-[90%] rounded-xl px-2.5 py-1.5 text-[11px] leading-relaxed",
                message.from === selfId
                  ? "ml-auto bg-accent-soft text-ink"
                  : "bg-surface-2 text-muted",
              )}
            >
              <p
                className="mb-0.5 text-[9px] font-bold"
                style={{ color: message.color }}
              >
                {message.name} · {relativeTime(new Date(message.at).toISOString())}
              </p>
              <p className="whitespace-pre-wrap break-words">{message.text}</p>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        <div className="flex gap-1.5 border-t border-line p-2.5">
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendChat();
              }
            }}
            placeholder="Сообщение…"
            className="field flex-1 bg-surface-2 text-[11.5px]"
          />
          <Button size="sm" variant="primary" onClick={sendChat}>
            <Send className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
