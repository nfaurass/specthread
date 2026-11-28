"use client";

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  id?: string;
}

export function Toggle({ checked, onChange, id }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      id={id}
      onClick={() => onChange(!checked)}
      className={`group relative inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full transition-colors duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 active:transform-none! ${
        checked ? "bg-accent" : "bg-stone-300 hover:bg-stone-400/80"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-[22px] w-[22px] rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-all duration-300 ease-spring group-active:w-[26px] ${
          checked ? "translate-x-[20px] group-active:translate-x-[18px]" : "translate-x-[2px]"
        }`}
      />
    </button>
  );
}
