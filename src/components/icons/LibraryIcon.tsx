"use client";

import { motion, useAnimation } from "motion/react";

interface LibraryIconProps {
  size?: number;
  className?: string;
}

const LibraryIcon = ({ size = 24, className }: LibraryIconProps) => {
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
            transition: { duration: 0.3, ease: "easeInOut" }
          }
        }}
      >
        {/* Book spine lines - animate with stagger */}
        <motion.path 
          d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"
          variants={{
            normal: { pathLength: 1, opacity: 1 },
            animate: { 
              pathLength: [0, 1],
              opacity: 1,
              transition: { duration: 0.5, ease: "easeOut" }
            }
          }}
        />
        <motion.path 
          d="M8 11h8"
          variants={{
            normal: { x: 0, opacity: 1 },
            animate: { 
              x: [2, 0],
              opacity: [0, 1],
              transition: { duration: 0.3, delay: 0.1 }
            }
          }}
        />
        <motion.path 
          d="M8 7h6"
          variants={{
            normal: { x: 0, opacity: 1 },
            animate: { 
              x: [2, 0],
              opacity: [0, 1],
              transition: { duration: 0.3, delay: 0.2 }
            }
          }}
        />
      </motion.svg>
    </div>
  );
};

export { LibraryIcon };
