"use client";

import { motion, useAnimation } from "motion/react";

interface BotIconProps {
  size?: number;
  className?: string;
}

const BotIcon = ({ size = 24, className }: BotIconProps) => {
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
          normal: { y: 0 },
          animate: { 
            y: [0, -2, 0],
            transition: { duration: 0.4, ease: "easeInOut" }
          }
        }}
      >
        {/* Bot head */}
        <motion.rect
          x="3"
          y="11"
          width="18"
          height="10"
          rx="2"
          variants={{
            normal: { scale: 1 },
            animate: { scale: 1 }
          }}
        />
        {/* Antenna */}
        <motion.path
          d="M12 2v4"
          variants={{
            normal: { rotate: 0 },
            animate: { 
              rotate: [0, -10, 10, 0],
              transition: { duration: 0.4, ease: "easeInOut" }
            }
          }}
          style={{ transformOrigin: "12px 6px" }}
        />
        {/* Antenna tip */}
        <motion.circle
          cx="12"
          cy="2"
          r="1"
          variants={{
            normal: { scale: 1 },
            animate: { 
              scale: [1, 1.3, 1],
              transition: { duration: 0.3 }
            }
          }}
        />
        {/* Left eye */}
        <motion.circle
          cx="8"
          cy="16"
          r="1"
          variants={{
            normal: { scale: 1 },
            animate: { 
              scale: [1, 0.5, 1],
              transition: { duration: 0.2, delay: 0.1 }
            }
          }}
        />
        {/* Right eye */}
        <motion.circle
          cx="16"
          cy="16"
          r="1"
          variants={{
            normal: { scale: 1 },
            animate: { 
              scale: [1, 0.5, 1],
              transition: { duration: 0.2, delay: 0.1 }
            }
          }}
        />
        {/* Ears */}
        <motion.path
          d="M3 14h-1a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h1"
          variants={{
            normal: { x: 0 },
            animate: { x: [-1, 0], transition: { duration: 0.2 } }
          }}
        />
        <motion.path
          d="M21 14h1a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-1"
          variants={{
            normal: { x: 0 },
            animate: { x: [1, 0], transition: { duration: 0.2 } }
          }}
        />
      </motion.svg>
    </div>
  );
};

export { BotIcon };
