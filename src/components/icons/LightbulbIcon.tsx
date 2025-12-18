"use client";

import { motion, useAnimation } from "motion/react";

interface LightbulbIconProps {
  size?: number;
  className?: string;
}

const LightbulbIcon = ({ size = 24, className }: LightbulbIconProps) => {
  const controls = useAnimation();

  return (
    <div
      className={`cursor-pointer select-none ${className}`}
      onMouseEnter={() => controls.start("animate")}
      onMouseLeave={() => controls.start("normal")}
    >
      <motion.svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={controls}
        variants={{
          normal: { scale: 1 },
          animate: { 
            scale: [1, 1.05, 1],
            transition: { duration: 0.3 }
          }
        }}
      >
        {/* Bulb */}
        <motion.path
          d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"
          variants={{
            normal: { filter: "drop-shadow(0 0 0px rgba(255, 200, 0, 0))" },
            animate: { 
              filter: [
                "drop-shadow(0 0 0px rgba(255, 200, 0, 0))",
                "drop-shadow(0 0 8px rgba(255, 200, 0, 0.6))",
                "drop-shadow(0 0 4px rgba(255, 200, 0, 0.3))"
              ],
              transition: { duration: 0.5 }
            }
          }}
        />
        {/* Base lines */}
        <motion.path 
          d="M9 18h6"
          variants={{
            normal: { opacity: 1 },
            animate: { opacity: 1 }
          }}
        />
        <motion.path 
          d="M10 22h4"
          variants={{
            normal: { opacity: 1 },
            animate: { opacity: 1 }
          }}
        />
        {/* Glow rays */}
        <motion.g
          variants={{
            normal: { opacity: 0, scale: 0.8 },
            animate: { 
              opacity: [0, 1, 0.7],
              scale: [0.8, 1.1, 1],
              transition: { duration: 0.4 }
            }
          }}
        >
          <line x1="12" y1="2" x2="12" y2="3" strokeWidth="1.5" />
          <line x1="4.22" y1="4.22" x2="4.93" y2="4.93" strokeWidth="1.5" />
          <line x1="19.78" y1="4.22" x2="19.07" y2="4.93" strokeWidth="1.5" />
          <line x1="2" y1="12" x2="3" y2="12" strokeWidth="1.5" />
          <line x1="21" y1="12" x2="22" y2="12" strokeWidth="1.5" />
        </motion.g>
      </motion.svg>
    </div>
  );
};

export { LightbulbIcon };
