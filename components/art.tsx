export function Toolbox() {
  return (
    <svg className="art" viewBox="0 0 420 340" aria-hidden="true">
      <circle cx="216" cy="169" r="152" fill="#f8f5dc" />
      <ellipse cx="210" cy="301" rx="184" ry="16" fill="#bccdb5" />
      <g
        stroke="#183e32"
        strokeWidth="5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <g transform="rotate(-23 115 180)">
          <rect x="103" y="65" width="26" height="163" rx="9" fill="#e5a961" />
          <path
            d="M57 47h77q35 0 45 34l-40-10-12 17H93V74H75v9H57Z"
            fill="#88a59b"
          />
        </g>
        <g transform="rotate(21 280 152)">
          <path
            d="M269 112a39 39 0 0 1-4-72v40h30V40a39 39 0 0 1 0 72v120h-26Z"
            fill="#a7c1bb"
          />
        </g>
        <g transform="rotate(42 315 182)">
          <rect x="304" y="75" width="20" height="142" fill="#d3e0db" />
          <rect x="294" y="55" width="40" height="86" rx="16" fill="#d67541" />
          <path d="M314 73v48" />
        </g>
        <path
          d="M150 171v-53q0-14 14-14h88q14 0 14 14v53h-18v-48h-80v48Z"
          fill="#38775e"
        />
        <rect x="59" y="161" width="302" height="135" rx="14" fill="#28674f" />
        <rect x="52" y="155" width="316" height="54" rx="10" fill="#51906a" />
        <path d="M84 273h252" stroke="#428464" />
        {[98, 287].map((x) => (
          <rect
            key={x}
            x={x}
            y="191"
            width="34"
            height="40"
            rx="6"
            fill="#f6c359"
          />
        ))}
        <path
          d="M190 222q-16-23 1-30 10-4 19 8 11-12 21-8 17 7 0 30l-21 18Z"
          fill="#fff4d7"
        />
        <circle cx="347" cy="276" r="36" fill="#edaa37" />
        <circle cx="347" cy="276" r="17" fill="#ffdf91" />
        <path d="M347 312h-89v-13h59" fill="#f9d271" />
        <path
          d="M52 125v20m-10-10h20m133-97v24m-12-12h24m158 9v20m-10-10h20"
          stroke="#bc612d"
        />
      </g>
    </svg>
  );
}
