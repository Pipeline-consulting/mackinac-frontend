"use client";

import { motion, useAnimation, Variants } from "motion/react";

interface MessageSquareIconProps {
  size?: number;
  className?: string;
}

const pathVariants: Variants = {
  normal: { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" },
  animate: { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" },
};

const MessageSquareIcon = ({ size = 24, className }: MessageSquareIconProps) => {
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
          normal: { scale: 1, rotate: 0 },
          animate: { 
            scale: [1, 1.1, 1],
            rotate: [0, -5, 5, 0],
            transition: { duration: 0.4, ease: "easeInOut" }
          }
        }}
      >
        <motion.path
          variants={pathVariants}
          animate={controls}
        />
      </motion.svg>
    </div>
  );
};

export { MessageSquareIcon };
