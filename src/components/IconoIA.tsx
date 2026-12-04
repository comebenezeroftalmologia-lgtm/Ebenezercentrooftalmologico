/** Icono "IA": anillo orbital animado (cian → violeta) con las letras AI fijas al centro. Original de Ebenezer, sin dependencias. */
export function IconoIA({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
      style={{
        filter:
          "drop-shadow(0 0 5px rgba(99,179,255,0.6)) drop-shadow(0 0 10px rgba(167,110,255,0.4))",
      }}
    >
      <defs>
        <linearGradient id="eb-ia-anillo" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#5EEAD4" />
          <stop offset="0.5" stopColor="#60A5FA" />
          <stop offset="1" stopColor="#C084FC" />
        </linearGradient>
        <linearGradient id="eb-ia-texto" x1="14" y1="16" x2="34" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#A5F3FC" />
          <stop offset="1" stopColor="#E9D5FF" />
        </linearGradient>
      </defs>

      {/* Anillo exterior + destello orbital con giro continuo suave */}
      <g>
        <circle cx="24" cy="24" r="19" stroke="url(#eb-ia-anillo)" strokeWidth="2.6" />
        <circle cx="10.2" cy="11" r="1.5" fill="#67E8F9">
          <animate
            attributeName="opacity"
            values="0.45;1;0.45"
            dur="2.2s"
            repeatCount="indefinite"
          />
        </circle>
        <path d="M38 9.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="#E0F2FE">
          <animate
            attributeName="opacity"
            values="0.65;1;0.65"
            dur="1.9s"
            repeatCount="indefinite"
          />
        </path>
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 24 24"
          to="360 24 24"
          dur="7.5s"
          repeatCount="indefinite"
        />
      </g>

      {/* Anillo interior segmentado en contragiro */}
      <g>
        <circle
          cx="24"
          cy="24"
          r="14.5"
          stroke="url(#eb-ia-anillo)"
          strokeOpacity="0.42"
          strokeWidth="1.2"
          strokeDasharray="11 7"
          strokeLinecap="round"
        />
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="360 24 24"
          to="0 24 24"
          dur="11s"
          repeatCount="indefinite"
        />
      </g>

      {/* Sigla AI firme y legible en el centro */}
      <text
        x="24"
        y="29.5"
        textAnchor="middle"
        fontSize="15"
        fontWeight="800"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fill="url(#eb-ia-texto)"
        letterSpacing="0.5"
      >
        AI
      </text>
    </svg>
  );
}
