"use client";

import { useEffect, useState } from "react";

export type CountryCodeOption = {
  code: string;
  label: string;
  flag: string;
};

export const COUNTRY_CODES: CountryCodeOption[] = [
  { code: "+57", label: "Colombia", flag: "🇨🇴" },
  { code: "+1", label: "EE. UU. / Canadá", flag: "🇺🇸" },
  { code: "+52", label: "México", flag: "🇲🇽" },
  { code: "+34", label: "España", flag: "🇪🇸" },
  { code: "+51", label: "Perú", flag: "🇵🇪" },
  { code: "+56", label: "Chile", flag: "🇨🇱" },
  { code: "+54", label: "Argentina", flag: "🇦🇷" },
  { code: "+593", label: "Ecuador", flag: "🇪🇨" },
  { code: "+507", label: "Panamá", flag: "🇵🇦" },
  { code: "+506", label: "Costa Rica", flag: "🇨🇷" },
  { code: "+55", label: "Brasil", flag: "🇧🇷" },
  { code: "+58", label: "Venezuela", flag: "🇻🇪" },
  { code: "+591", label: "Bolivia", flag: "🇧🇴" },
  { code: "+595", label: "Paraguay", flag: "🇵🇾" },
  { code: "+598", label: "Uruguay", flag: "🇺🇾" },
  { code: "+502", label: "Guatemala", flag: "🇬🇹" },
  { code: "+503", label: "El Salvador", flag: "🇸🇻" },
  { code: "+504", label: "Honduras", flag: "🇭🇳" },
  { code: "+505", label: "Nicaragua", flag: "🇳🇮" },
  { code: "+44", label: "Reino Unido", flag: "🇬🇧" },
  { code: "+33", label: "Francia", flag: "🇫🇷" },
  { code: "+49", label: "Alemania", flag: "🇩🇪" },
];

const SORTED_CODES = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);

function parsePhoneValue(raw: string): { code: string; number: string; isCustom: boolean } {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { code: "+57", number: "", isCustom: false };
  }

  // Match known +XX prefix
  if (trimmed.startsWith("+")) {
    const matched = SORTED_CODES.find((c) => trimmed.startsWith(c.code));
    if (matched) {
      return {
        code: matched.code,
        number: trimmed.slice(matched.code.length).trim(),
        isCustom: false,
      };
    }
    const customMatch = trimmed.match(/^(\+\d{1,4})\s*(.*)$/);
    if (customMatch) {
      return { code: customMatch[1]!, number: customMatch[2] || "", isCustom: true };
    }
  }

  // Match digits starting with known country code (e.g. 573001234567)
  const digitsOnly = trimmed.replace(/\D/g, "");
  if (digitsOnly.length >= 10) {
    const matched = SORTED_CODES.find((c) => digitsOnly.startsWith(c.code.slice(1)));
    if (matched) {
      return {
        code: matched.code,
        number: digitsOnly.slice(matched.code.length - 1),
        isCustom: false,
      };
    }
  }

  return { code: "+57", number: trimmed, isCustom: false };
}

type Props = {
  value: string;
  onChange: (combined: string) => void;
  placeholder?: string;
  digitsOnly?: boolean;
  className?: string;
};

export function PhoneCodeInput({
  value,
  onChange,
  placeholder = "300 000 0000",
  digitsOnly = false,
  className = "",
}: Props) {
  const [selectedCode, setSelectedCode] = useState("+57");
  const [customMode, setCustomMode] = useState(false);
  const [customCode, setCustomCode] = useState("+");
  const [localNumber, setLocalNumber] = useState("");

  useEffect(() => {
    const parsed = parsePhoneValue(value);
    setSelectedCode(parsed.code);
    setCustomMode(parsed.isCustom);
    if (parsed.isCustom) setCustomCode(parsed.code);
    setLocalNumber(parsed.number);
  }, [value]);

  function emit(code: string, num: string) {
    const cleanNum = digitsOnly ? num.replace(/\D/g, "") : num.trim();
    if (!cleanNum) {
      onChange("");
      return;
    }
    const cleanCode = code.startsWith("+") ? code : `+${code.replace(/\D/g, "")}`;
    if (digitsOnly) {
      onChange(`${cleanCode.replace(/\D/g, "")}${cleanNum}`);
    } else {
      onChange(`${cleanCode} ${cleanNum}`);
    }
  }

  return (
    <div className={`flex flex-wrap sm:flex-nowrap items-center gap-1.5 ${className}`}>
      <select
        value={customMode ? "__custom" : selectedCode}
        onChange={(e) => {
          const val = e.target.value;
          if (val === "__custom") {
            setCustomMode(true);
            setCustomCode("+");
          } else {
            setCustomMode(false);
            setSelectedCode(val);
            emit(val, localNumber);
          }
        }}
        aria-label="Indicativo de país"
        className="shrink-0 rounded-md border bg-background px-2 py-2 text-xs font-medium text-foreground focus:border-brand focus:outline-none"
      >
        {COUNTRY_CODES.map((c) => (
          <option key={`${c.code}-${c.label}`} value={c.code}>
            {c.flag} {c.code}
          </option>
        ))}
        <option value="__custom">🌐 Otro (+)</option>
      </select>

      {customMode && (
        <input
          value={customCode}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^\d+]/g, "");
            const next = raw.startsWith("+") ? raw : `+${raw.replace(/\+/g, "")}`;
            const trimmed = next.slice(0, 5);
            setCustomCode(trimmed);
            emit(trimmed, localNumber);
          }}
          placeholder="+44"
          aria-label="Indicativo personalizado"
          className="w-16 shrink-0 rounded-md border bg-background px-2 py-2 text-xs text-foreground focus:border-brand focus:outline-none"
        />
      )}

      <input
        type="tel"
        value={localNumber}
        onChange={(e) => {
          const next = e.target.value;
          setLocalNumber(next);
          emit(customMode ? customCode : selectedCode, next);
        }}
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm text-foreground focus:border-brand focus:outline-none"
      />
    </div>
  );
}
