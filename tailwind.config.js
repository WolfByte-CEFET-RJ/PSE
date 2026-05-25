/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],

  theme: {
    extend: {
      colors: {
        primary: '#00629B',
        'primary-hover': '#00517F',
        'primary-light': '#D1E4FF',
        accent: '#FF7D7D',
        'accent-hover': '#FF6868',
        'accent-light': '#FFE2E2',
        'accent-soft': '#FFF4F4',

        success: '#16A34A',
        'success-light': '#DCFCE7',

        warning: '#F59E0B',
        'warning-light': '#FEF3C7',

        error: '#DC2626',
        'error-light': '#FEE2E2',

        info: '#2563EB',
        'info-light': '#DBEAFE',

        background: '#F8FAFC',
        surface: '#FFFFFF',
        'surface-muted': '#F8F8FB',

        border: '#E2E8F0',
        'border-light': '#F1F5F9',

        'text-primary': '#0F172A',
        'text-secondary': '#64748B',
        'text-muted': '#94A3B8',
      },

      fontFamily: {
        headline: ['Outfit', 'sans-serif'],
        body: ['Plus Jakarta Sans', 'sans-serif'],
      },

      spacing: {
        xs: '4px',
        sm: '8px',
        md: '16px',
        lg: '24px',
        xl: '32px',
        xxl: '48px',
        xxxl: '64px',
      },

      borderRadius: {
        sm: '10px',
        md: '16px',
        lg: '24px',
        xl: '32px',
        xxl: '40px',
        full: '999px',
      },

      boxShadow: {
        sm: '0 2px 8px rgba(0,0,0,0.04)',
        md: '0 4px 12px rgba(0,0,0,0.06)',
        lg: '0 8px 24px rgba(0,0,0,0.08)',
        xl: '0 16px 40px rgba(0,0,0,0.10)',
      },

      zIndex: {
        dropdown: '100',
        sticky: '200',
        overlay: '300',
        modal: '400',
        toast: '500',
      },

      transitionDuration: {
        fast: '150ms',
        normal: '200ms',
        slow: '300ms',
      },
    },
  },

  plugins: [],
};
