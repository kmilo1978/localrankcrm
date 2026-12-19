"use client";

import { useCallback, useEffect, useState } from "react";
import { Fingerprint, Lock, ShieldCheck, Trash2 } from "lucide-react";

const BIO_ENABLED_KEY = "bio_lock_enabled";
const BIO_CRED_ID_KEY = "bio_lock_cred_id";
const BIO_PIN_KEY = "bio_lock_pin";
const BIO_UNLOCKED_SESSION_KEY = "bio_lock_unlocked";
const LOCK_EVENT = "localrank-biometric-lock-now";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    view[i] = binary.charCodeAt(i);
  }
  return view;
}

function randomChallenge(): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(32);
  const view = new Uint8Array(buffer);
  crypto.getRandomValues(view);
  return view;
}

async function checkBiometricSupport(): Promise<{
  supported: boolean;
  reason?: string;
}> {
  if (typeof window === "undefined") return { supported: false };
  if (!window.isSecureContext) {
    return {
      supported: false,
      reason: "Para activar la huella abre el CRM en tu dirección segura https:// (Vercel).",
    };
  }
  if (!window.PublicKeyCredential || !navigator.credentials) {
    return {
      supported: false,
      reason: "Este navegador no admite bloqueo con huella / rostro.",
    };
  }
  try {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        supported: false,
        reason: "Este dispositivo no tiene huella o rostro configurado en el sistema.",
      };
    }
    return { supported: true };
  } catch {
    return {
      supported: false,
      reason: "No se pudo verificar el lector biométrico en este dispositivo.",
    };
  }
}

export function BiometricLockGate() {
  const [locked, setLocked] = useState(false);
  const [hasCred, setHasCred] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);

  const syncLockState = useCallback(() => {
    if (typeof window === "undefined") return;
    const enabled = localStorage.getItem(BIO_ENABLED_KEY) === "1";
    const credId = localStorage.getItem(BIO_CRED_ID_KEY);
    const pin = localStorage.getItem(BIO_PIN_KEY);
    setHasCred(Boolean(credId));
    setHasPin(Boolean(pin));
    if (!enabled) {
      setLocked(false);
      return;
    }
    const unlockedInSession = sessionStorage.getItem(BIO_UNLOCKED_SESSION_KEY) === "1";
    setLocked(!unlockedInSession);
  }, []);

  useEffect(() => {
    syncLockState();

    const onLockNow = () => {
      sessionStorage.removeItem(BIO_UNLOCKED_SESSION_KEY);
      setError("");
      setPinInput("");
      setLocked(true);
    };
    window.addEventListener(LOCK_EVENT, onLockNow);
    return () => window.removeEventListener(LOCK_EVENT, onLockNow);
  }, [syncLockState]);

  const unlockWithBiometric = useCallback(async () => {
    setError("");
    const credIdB64 = localStorage.getItem(BIO_CRED_ID_KEY);
    if (!credIdB64) {
      setError("No hay una huella registrada en este dispositivo. Usa tu PIN de respaldo.");
      return;
    }

    setVerifying(true);
    try {
      const cred = await navigator.credentials.get({
        publicKey: {
          challenge: randomChallenge(),
          allowCredentials: [
            {
              id: base64ToBytes(credIdB64),
              type: "public-key",
            },
          ],
          userVerification: "required",
          timeout: 60000,
        },
      });
      if (cred) {
        sessionStorage.setItem(BIO_UNLOCKED_SESSION_KEY, "1");
        setLocked(false);
        setPinInput("");
      } else {
        setError("No se pudo verificar la huella. Intenta de nuevo o usa tu PIN.");
      }
    } catch {
      setError("Verificación cancelada o no reconocida. Intenta de nuevo o usa tu PIN.");
    } finally {
      setVerifying(false);
    }
  }, []);

  function unlockWithPin(e: React.FormEvent) {
    e.preventDefault();
    const savedPin = localStorage.getItem(BIO_PIN_KEY) || "";
    if (!savedPin) return;
    if (pinInput.trim() === savedPin) {
      sessionStorage.setItem(BIO_UNLOCKED_SESSION_KEY, "1");
      setLocked(false);
      setPinInput("");
      setError("");
    } else {
      setError("PIN incorrecto. Intenta de nuevo.");
    }
  }

  if (!locked) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#00288e] p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand/10">
          <Fingerprint className="h-9 w-9 text-brand" />
        </div>

        <div>
          <h2 className="text-lg font-bold text-slate-900">LocalRank CRM bloqueado</h2>
          <p className="mt-1 text-xs text-slate-600">
            Confirma tu identidad con tu huella, rostro o PIN para entrar.
          </p>
        </div>

        {hasCred && (
          <button
            type="button"
            onClick={() => void unlockWithBiometric()}
            disabled={verifying}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            <Fingerprint className="h-5 w-5" />
            {verifying ? "Verificando..." : "Desbloquear con huella / rostro"}
          </button>
        )}

        {hasPin && (
          <form onSubmit={unlockWithPin} className="space-y-2 border-t pt-4 text-left">
            <label className="block text-xs font-medium text-slate-700">
              O entra con tu PIN de respaldo
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-center font-mono text-base tracking-widest text-slate-900 focus:border-brand focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100"
              >
                Entrar
              </button>
            </div>
          </form>
        )}

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

export function BiometricLockSettingsCard() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [supportReason, setSupportReason] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [pinDraft, setPinDraft] = useState("");
  const [working, setWorking] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");

  useEffect(() => {
    setEnabled(localStorage.getItem(BIO_ENABLED_KEY) === "1");
    void checkBiometricSupport().then((res) => {
      setSupported(res.supported);
      setSupportReason(res.reason || "");
    });
  }, []);

  async function enableBiometric() {
    setErrMsg("");
    setStatusMsg("");
    const cleanPin = pinDraft.trim();
    if (cleanPin && cleanPin.length < 4) {
      setErrMsg("El PIN de respaldo debe tener entre 4 y 6 dígitos.");
      return;
    }

    setWorking(true);
    try {
      const userId = new Uint8Array(16);
      crypto.getRandomValues(userId);
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge: randomChallenge(),
          rp: { name: "LocalRank CRM" },
          user: {
            id: userId,
            name: "localrank-device-owner",
            displayName: "Propietario LocalRank CRM",
          },
          pubKeyCredParams: [
            { alg: -7, type: "public-key" },
            { alg: -257, type: "public-key" },
          ],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
          },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!cred) {
        setErrMsg("No se completó el registro de huella.");
        return;
      }

      const rawId = new Uint8Array(cred.rawId);
      localStorage.setItem(BIO_CRED_ID_KEY, bytesToBase64(rawId));
      if (cleanPin) {
        localStorage.setItem(BIO_PIN_KEY, cleanPin);
      }
      localStorage.setItem(BIO_ENABLED_KEY, "1");
      sessionStorage.setItem(BIO_UNLOCKED_SESSION_KEY, "1");
      setEnabled(true);
      setPinDraft("");
      setStatusMsg(
        "Bloqueo con huella activado en este dispositivo. Solo se pedirá en este celular/PC."
      );
    } catch {
      setErrMsg(
        "No se pudo registrar la huella. Verifica que tu dispositivo tenga bloqueo biométrico y que estés en https://."
      );
    } finally {
      setWorking(false);
    }
  }

  function disableBiometric() {
    localStorage.removeItem(BIO_ENABLED_KEY);
    localStorage.removeItem(BIO_CRED_ID_KEY);
    localStorage.removeItem(BIO_PIN_KEY);
    sessionStorage.removeItem(BIO_UNLOCKED_SESSION_KEY);
    setEnabled(false);
    setStatusMsg("Bloqueo con huella desactivado en este dispositivo.");
    setErrMsg("");
  }

  function lockNow() {
    window.dispatchEvent(new CustomEvent(LOCK_EVENT));
  }

  return (
    <div className="rounded-lg border p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-semibold">
            <Fingerprint className="h-4 w-4 text-brand" />
            Bloqueo rápido con huella / rostro
          </h4>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Al abrir el CRM en este celular o computador te pedirá tu huella o rostro (tipo app del banco).
            No afecta tus otros dispositivos.
          </p>
        </div>
        {enabled && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" /> Activo
          </span>
        )}
      </div>

      {supported === false && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {supportReason}
        </div>
      )}

      {!enabled ? (
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              PIN de respaldo (opcional, 4 a 6 dígitos por si falla el lector)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ""))}
              placeholder="Ej: 1234"
              className="w-40 rounded-md border px-3 py-2 font-mono text-sm focus:border-brand focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void enableBiometric()}
            disabled={working || supported === false}
            className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
          >
            <Fingerprint className="h-4 w-4" />
            {working ? "Registrando huella..." : "Activar huella en este dispositivo"}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={lockNow}
            className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            <Lock className="h-3.5 w-3.5" /> Probar bloqueo ahora
          </button>
          <button
            type="button"
            onClick={disableBiometric}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Desactivar
          </button>
        </div>
      )}

      {statusMsg && (
        <p className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
          {statusMsg}
        </p>
      )}
      {errMsg && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
          {errMsg}
        </p>
      )}
    </div>
  );
}
