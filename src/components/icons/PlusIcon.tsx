"use client";

import { motion, useAnimation } from "motion/react";

interface PlusIconProps {
  size?: number;
  className?: string;
}

const PlusIcon = ({ size = 24, className }: PlusIconProps) => {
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
          normal: { rotate: 0 },
          animate: { 
            rotate: 90,
            transition: { duration: 0.3, ease: "easeInOut" }
          }
        }}
      >
        <motion.path
          d="M5 12h14"
          variants={{
            normal: { scaleX: 1 },
            animate: { 
              scaleX: [1, 1.1, 1],
              transition: { duration: 0.2 }
            }
          }}
        />
        <motion.path
          d="M12 5v14"
          variants={{
            normal: { scaleY: 1 },
            animate: { 
              scaleY: [1, 1.1, 1],
              transition: { duration: 0.2 }
            }
          }}
        />
      </motion.svg>
    </div>
  );
};

export { PlusIcon };
