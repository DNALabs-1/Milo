import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Voice input through the browser's built-in speech recognition.
 * Works in Chrome, Edge and Safari; Firefox has no support, so `supported` is false there.
 * The page must be served from https or localhost, and the browser asks for the microphone once.
 *
 *   const voice = useDictation({ lang: "en-US", onText: (finalText, interimText) => … });
 *   voice.supported / voice.listening / voice.error / voice.toggle() / voice.stop()
 */
// The Web Speech API is not in TypeScript's DOM types yet, so the parts used here are declared.
interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  0: SpeechAlternative;
}
interface SpeechResultEvent extends Event {
  results: ArrayLike<SpeechResult>;
}
interface SpeechErrorEvent extends Event {
  error: string;
}
interface SpeechRecognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognizerClass = new () => SpeechRecognizer;
type SpeechWindow = Window & { SpeechRecognition?: RecognizerClass; webkitSpeechRecognition?: RecognizerClass };

const Recognition: RecognizerClass | null =
  typeof window !== "undefined"
    ? (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition || null
    : null;

const MESSAGES: Record<string, string> = {
  "not-allowed": "Microphone access is blocked",
  "service-not-allowed": "Microphone access is blocked",
  "audio-capture": "No microphone found",
  network: "Speech service is unreachable",
};

export interface DictationOptions {
  lang?: string;
  onText?: (finalText: string, interimText: string) => void;
  onStart?: () => void;
}

export function useDictation({ lang = "en-US", onText, onStart }: DictationOptions = {}) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const session = useRef<SpeechRecognizer | null>(null);
  const handlers = useRef({ onText, onStart });
  handlers.current = { onText, onStart };

  const stop = useCallback(() => {
    session.current?.stop();
  }, []);

  const start = useCallback(() => {
    if (!Recognition || session.current) return;
    const rec = new Recognition();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true; // words appear while you are still speaking

    rec.onstart = () => {
      setError("");
      setListening(true);
      handlers.current.onStart?.();
    };
    rec.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = 0; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += piece;
        else interimText += piece;
      }
      handlers.current.onText?.(finalText, interimText);
    };
    rec.onerror = (event) => {
      if (event.error !== "aborted" && event.error !== "no-speech") {
        setError(MESSAGES[event.error] || "Voice input failed");
      }
    };
    rec.onend = () => {
      session.current = null;
      setListening(false);
    };

    session.current = rec;
    try {
      rec.start();
    } catch {
      session.current = null;
    }
  }, [lang]);

  const toggle = useCallback(() => (session.current ? stop() : start()), [start, stop]);

  // the error note clears itself
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(""), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  useEffect(() => () => session.current?.abort(), []);

  return { supported: !!Recognition, listening, error, start, stop, toggle };
}
