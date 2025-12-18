"use client";

import { motion, useAnimation } from "motion/react";

interface StarIconProps {
  size?: number;
  className?: string;
  filled?: boolean;
}

const StarIcon = ({ size = 24, className, filled = false }: StarIconProps) => {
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
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={controls}
        variants={{
          normal: { scale: 1, rotate: 0 },
          animate: { 
            scale: [1, 1.2, 1],
            rotate: [0, 15, -15, 0],
            transition: { duration: 0.5, ease: "easeInOut" }
          }
        }}
      >
        <motion.polygon
          points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
          variants={{
            normal: { opacity: 1 },
            animate: { 
              opacity: [1, 0.8, 1],
              transition: { duration: 0.3 }
            }
          }}
        />
      </motion.svg>
    </div>
  );
};

export { StarIcon };
