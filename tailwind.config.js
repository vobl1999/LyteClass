/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/renderer/**/*.html',
    './src/renderer/**/*.js'
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'on-tertiary-fixed': '#410004',
        'on-background': '#131b2e',
        'error-container': '#ffdad6',
        'primary-fixed': '#dbe1ff',
        'secondary': '#006c49',
        'outline': '#737686',
        'border-crisp': '#e2e8f0',
        'surface-container-lowest': '#ffffff',
        'surface-container': '#eaedff',
        'on-surface': '#131b2e',
        'inverse-primary': '#b4c5ff',
        'on-surface-variant': '#434655',
        'surface-variant': '#dae2fd',
        'surface-container-high': '#e2e7ff',
        'secondary-fixed': '#6ffbbe',
        'primary': '#0037b0',
        'on-primary-container': '#eeefff',
        'surface-tint': '#0053db',
        'inverse-surface': '#283044',
        'surface': '#faf8ff',
        'on-error': '#ffffff',
        'background': '#faf8ff',
        'outline-variant': '#e2e8f0',
        'on-secondary-fixed-variant': '#005236',
        'error': '#ba1a1a',
        'on-secondary-container': '#00714d',
        'on-primary': '#ffffff',
        'on-tertiary-fixed-variant': '#930013',
        'on-primary-fixed-variant': '#003ea8',
        'on-secondary': '#ffffff',
        'on-secondary-fixed': '#002113',
        'on-primary-fixed': '#00174b',
        'primary-container': '#1d4ed8',
        'tertiary': '#8f000b',
        'secondary-fixed-dim': '#4edea3',
        'on-tertiary-container': '#ffecea',
        'surface-container-highest': '#dae2fd',
        'tertiary-fixed': '#ffdad7',
        'surface-container-low': '#f2f3ff',
        'tertiary-fixed-dim': '#ffb3ad',
        'on-error-container': '#93000a',
        'surface-bright': '#faf8ff',
        'primary-fixed-dim': '#b4c5ff',
        'inverse-on-surface': '#eef0ff',
        'surface-dim': '#d2d9f4',
        'tertiary-container': '#bb0112',
        'secondary-container': '#6cf8bb',
        'on-tertiary': '#ffffff',
        'amber-warning': '#d97706'
      },
      borderRadius: {
        DEFAULT: '0.125rem',
        sm: '0.125rem',
        md: '0.25rem',
        lg: '0.25rem',
        xl: '0.25rem',
        full: '0.25rem'
      },
      spacing: {
        'space-lg': '1.5rem',
        'space-xl': '2rem',
        gutter: '1rem',
        margin: '1.5rem',
        'space-xs': '0.25rem',
        'space-md': '1rem',
        'space-sm': '0.5rem'
      },
      fontFamily: {
        sans: ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'Source Han Sans SC', 'sans-serif'],
        'label-sm': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'headline-md': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'title-md': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'headline-lg-mobile': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'headline-lg': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'label-lg': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'label-md': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'headline-sm': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'body-lg': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'title-lg': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'body-md': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif'],
        'body-sm': ['Inter', 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'sans-serif']
      },
      fontSize: {
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.02em', fontWeight: '600' }],
        'headline-md': ['22px', { lineHeight: '28px', letterSpacing: '-0.015em', fontWeight: '600' }],
        'title-md': ['14px', { lineHeight: '20px', fontWeight: '600' }],
        'headline-lg-mobile': ['24px', { lineHeight: '32px', letterSpacing: '-0.02em', fontWeight: '600' }],
        'headline-lg': ['28px', { lineHeight: '36px', letterSpacing: '-0.02em', fontWeight: '600' }],
        'label-lg': ['13px', { lineHeight: '18px', fontWeight: '500' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.01em', fontWeight: '500' }],
        'headline-sm': ['18px', { lineHeight: '24px', letterSpacing: '-0.01em', fontWeight: '600' }],
        'body-lg': ['15px', { lineHeight: '22px', fontWeight: '400' }],
        'title-lg': ['16px', { lineHeight: '24px', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '20px', fontWeight: '400' }],
        'body-sm': ['13px', { lineHeight: '18px', fontWeight: '400' }]
      },
      keyframes: {
        slideDownFade: {
          '0%': { opacity: '0', transform: 'translate(-50%, -20px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translate(-50%, 0) scale(1)' }
        },
        toastIn: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' }
        }
      },
      animation: {
        'alert-in': 'slideDownFade 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'toast-in': 'toastIn 0.18s ease-out forwards',
        'fade-in': 'fadeIn 0.15s ease-out forwards'
      }
    }
  },
  plugins: []
};
