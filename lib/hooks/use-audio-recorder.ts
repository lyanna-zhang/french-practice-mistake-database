"use client";

import { useEffect, useRef, useState } from "react";

type RecorderStatus = "idle" | "requesting" | "recording" | "processing" | "error";

function getPreferredMimeType() {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
  ];

  return candidates.find(
    (candidate) =>
      typeof MediaRecorder !== "undefined" &&
      MediaRecorder.isTypeSupported(candidate),
  );
}

export function useAudioRecorder() {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const pendingResolverRef = useRef<
    ((value: { blob: Blob; mimeType: string }) => void) | null
  >(null);
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      mediaRecorderRef.current?.stream.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function startRecording() {
    if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
      setStatus("error");
      setError("MediaRecorder is not available in this browser.");
      return;
    }

    setStatus("requesting");
    setError(null);

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = getPreferredMimeType();
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    chunksRef.current = [];
    mediaRecorderRef.current = recorder;
    mediaStreamRef.current = stream;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, {
        type: recorder.mimeType || mimeType || "audio/webm",
      });
      pendingResolverRef.current?.({
        blob,
        mimeType: recorder.mimeType || mimeType || "audio/webm",
      });
      pendingResolverRef.current = null;
      stream.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
      chunksRef.current = [];
    };

    recorder.start();
    setStatus("recording");
  }

  async function stopRecording() {
    const recorder = mediaRecorderRef.current;

    if (!recorder || recorder.state !== "recording") {
      throw new Error("Recorder is not active.");
    }

    setStatus("processing");

    return new Promise<{ blob: Blob; mimeType: string }>((resolve) => {
      pendingResolverRef.current = resolve;
      recorder.stop();
    });
  }

  return {
    status,
    error,
    setError,
    setStatus,
    startRecording,
    stopRecording,
  };
}
