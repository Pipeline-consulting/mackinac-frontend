
import type { Config } from "tailwindcss";

export default {
	darkMode: ["class"],
	content: [
		"./pages/**/*.{ts,tsx}",
		"./components/**/*.{ts,tsx}",
		"./app/**/*.{ts,tsx}",
		"./src/**/*.{ts,tsx}",
	],
	prefix: "",
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
			colors: {
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))'
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))'
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))'
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
				},
				calypso: {
					'50': '#e8fffe',
					'100': '#c5fffc',
					'200': '#92fff9',
					'300': '#47fff6',
					'400': '#00fffd',
					'500': '#00e3ff',
					'600': '#00b3d7',
					'700': '#008dac',
					'800': '#006c85',
					'900': '#055c74',
					'950': '#003d51',
				},
				'mine-shaft': {
					'50': '#f6f6f6',
					'100': '#e7e7e7',
					'200': '#d1d1d1',
					'300': '#b0b0b0',
					'400': '#888888',
					'500': '#6d6d6d',
					'600': '#5d5d5d',
					'700': '#4f4f4f',
					'800': '#454545',
					'900': '#333333',
					'950': '#262626',
				},
				// Values live in src/index.css so the New UI (PIP-1561) can swap them.
				shakespeare: {
					'50': 'rgb(var(--shakespeare-50) / <alpha-value>)',
					'100': 'rgb(var(--shakespeare-100) / <alpha-value>)',
					'200': 'rgb(var(--shakespeare-200) / <alpha-value>)',
					'300': 'rgb(var(--shakespeare-300) / <alpha-value>)',
					'400': 'rgb(var(--shakespeare-400) / <alpha-value>)',
					'500': 'rgb(var(--shakespeare-500) / <alpha-value>)',
					'600': 'rgb(var(--shakespeare-600) / <alpha-value>)',
					'700': 'rgb(var(--shakespeare-700) / <alpha-value>)',
					'800': 'rgb(var(--shakespeare-800) / <alpha-value>)',
					'900': 'rgb(var(--shakespeare-900) / <alpha-value>)',
					'950': 'rgb(var(--shakespeare-950) / <alpha-value>)',
				}
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			boxShadow: {
				'header': 'var(--shadow-header)'
			},
			keyframes: {
				'accordion-down': {
					from: {
						height: '0'
					},
					to: {
						height: 'var(--radix-accordion-content-height)'
					}
				},
				'accordion-up': {
					from: {
						height: 'var(--radix-accordion-content-height)'
					},
					to: {
						height: '0'
					}
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out'
			}
		}
	},
	plugins: [require("tailwindcss-animate"), require("@tailwindcss/container-queries")],
} satisfies Config;
