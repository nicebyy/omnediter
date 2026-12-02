import React, { useEffect, useRef, useState } from 'react';

const MEOW_LINES = ['NYA//NET', '0xCAT', 'PURR.EXE', 'MEOW_OS', 'CYBER_PAW'];

export const CyberCat: React.FC = () => {
  const [pos, setPos] = useState({ x: 82, y: 78 });
  const [facingRight, setFacingRight] = useState(true);
  const [speech, setSpeech] = useState<string | null>(null);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const moveCat = () => {
      setPos((prev) => {
        const nextX = 12 + Math.random() * 78;
        const nextY = 14 + Math.random() * 72;
        setFacingRight(nextX >= prev.x);
        return { x: nextX, y: nextY };
      });
    };

    const timer = setInterval(moveCat, 4800);
    return () => {
      clearInterval(timer);
      if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    };
  }, []);

  const handlePet = () => {
    const line = MEOW_LINES[Math.floor(Math.random() * MEOW_LINES.length)];
    setSpeech(line);
    if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    speechTimerRef.current = setTimeout(() => setSpeech(null), 1600);
  };

  return (
    <div
      style={{
        left: `${pos.x}%`,
        top: `${pos.y}%`,
        transition: 'left 4.2s ease-in-out, top 4.2s ease-in-out',
      }}
      className="no-print pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 select-none"
    >
      <div className="relative animate-bounce" style={{ animationDuration: '2.6s' }}>
        {speech && (
          <div className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded border border-[#00f3ff] bg-[#05070e]/95 px-2 py-0.5 font-mono text-[10px] text-[#00f3ff] shadow-[0_0_10px_rgba(0,243,255,0.45)]">
            {speech}
          </div>
        )}

        <button
          type="button"
          onClick={handlePet}
          title="CYBER//CAT"
          className="pointer-events-auto block cursor-pointer focus:outline-none"
          style={{
            transform: facingRight ? 'scaleX(1)' : 'scaleX(-1)',
          }}
        >
          <svg
            viewBox="0 0 64 64"
            className="h-12 w-12 drop-shadow-[0_0_10px_rgba(0,243,255,0.55)] transition-transform hover:scale-110"
          >
            {/* Floating Hover Ring */}
            <ellipse
              cx="32"
              cy="56"
              rx="16"
              ry="3.5"
              fill="none"
              stroke="#00f3ff"
              strokeOpacity="0.55"
              strokeWidth="1.5"
            />
            {/* Tail */}
            <path
              d="M14 42 C6 36, 7 24, 15 26"
              fill="none"
              stroke="#ff007f"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {/* Body */}
            <rect
              x="16"
              y="30"
              width="28"
              height="20"
              rx="9"
              fill="#0c1322"
              stroke="#00f3ff"
              strokeWidth="2.2"
            />
            {/* Neon Collar */}
            <line
              x1="20"
              y1="32"
              x2="42"
              y2="32"
              stroke="#ff007f"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Head + Ears */}
            <path
              d="M18 28 L16 12 L26 20 H38 L48 12 L46 28 C46 33, 18 33, 18 28 Z"
              fill="#0c1322"
              stroke="#00f3ff"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Inner Ears */}
            <polygon points="19,16 24,20 19,22" fill="#ff007f" />
            <polygon points="45,16 40,20 45,22" fill="#ff007f" />
            {/* Cyber Visor Eyes */}
            <rect x="23" y="23" width="6" height="3" rx="1" fill="#00f3ff" />
            <rect x="35" y="23" width="6" height="3" rx="1" fill="#00f3ff" />
            {/* Tiny Nose */}
            <polygon points="31,27 33,27 32,29" fill="#ff007f" />
          </svg>
        </button>
      </div>
    </div>
  );
};
