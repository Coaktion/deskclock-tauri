import { useEffect, useState } from "react";
import { Field, Input, Select, SettingLabel } from "@presentation/components/ui";

export function SliderRow({
  label,
  description,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <SettingLabel label={label} description={description} />
        <span className="text-sm font-mono tabular-nums text-fg-secondary shrink-0">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-accent"
      />
    </div>
  );
}

export function SelectRow({
  label,
  description,
  value,
  options,
  onChange,
}: {
  label: string;
  description?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <SettingLabel label={label} description={description} />
      <Select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="shrink-0"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function NumberInputWithCommit({
  id,
  label,
  min,
  max,
  committed,
  onCommit,
  inputClassName,
}: {
  id?: string;
  /** Ausente, o campo fica sem rótulo próprio: quem o nomeia é a linha em
   *  volta, com o texto à esquerda e o controle à direita (a porta da API). */
  label?: string;
  min: number;
  max: number;
  committed: number;
  onCommit: (v: number) => void;
  inputClassName?: string;
}) {
  const [input, setInput] = useState(String(committed));

  useEffect(() => {
    setInput(String(committed));
  }, [committed]);

  function handleBlur() {
    const parsed = parseInt(input, 10);
    if (isNaN(parsed) || parsed < min || parsed > max) {
      setInput(String(committed));
      return;
    }
    onCommit(parsed);
  }

  const field = (
    <Input
      id={id}
      type="number"
      variant={label ? "bare" : "boxed"}
      min={min}
      max={max}
      value={input}
      onChange={(e) => setInput(e.target.value)}
      onBlur={handleBlur}
      className={inputClassName ?? "w-full font-mono tabular-nums"}
    />
  );

  return label ? <Field label={label}>{field}</Field> : field;
}

/**
 * Hora "HH:MM" que só grava ao perder o foco, como o `NumberInputWithCommit`. O
 * que `accept` recusa volta ao valor gravado — a jornada não pode terminar antes
 * de começar, e gravar meio caminho deixaria as lacunas do Lançamento Manual sem
 * pontas por um instante.
 */
export function TimeInputWithCommit({
  label,
  committed,
  accept,
  onCommit,
}: {
  label: string;
  committed: string;
  accept: (v: string) => boolean;
  onCommit: (v: string) => void;
}) {
  const [input, setInput] = useState(committed);

  useEffect(() => {
    setInput(committed);
  }, [committed]);

  function handleBlur() {
    if (input === committed) return;
    if (!accept(input)) {
      setInput(committed);
      return;
    }
    onCommit(input);
  }

  return (
    <Field label={label}>
      <Input
        type="time"
        variant="bare"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onBlur={handleBlur}
        className="w-full font-mono tabular-nums"
      />
    </Field>
  );
}

/** Escolha dentro de um grupo — retangular, ao contrário da pílula de filtro. */
export function ChoiceChip({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className={`px-2.5 py-1 rounded-chip text-sm font-medium border transition-colors ${
        active
          ? "bg-accent/10 border-accent/40 text-accent-text"
          : "bg-raised border-border text-fg-muted hover:border-fg-muted hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}
