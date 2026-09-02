module.exports = {
  darkMode: ["selector", '[zaui-theme="dark"]'],
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      screens: {
        xs: "360px",
      },
      colors: {
        brand: "#1264d8",
        "brand-strong": "#0b4cad",
        "brand-soft": "#eaf2ff",
        ink: "#152238",
        "ink-soft": "#53647c",
        muted: "#718198",
        canvas: "#f6f8fb",
        surface: "#ffffff",
        "surface-muted": "#f1f4f8",
        line: "#e4e9f0",
        success: "#18864b",
        "success-soft": "#eaf8f0",
        warning: "#a86200",
        "warning-soft": "#fff5df",
        danger: "#c63d3d",
        "danger-soft": "#fff0f0",
        "info-soft": "#edf5ff",
      },
      fontFamily: {
        sans: [
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
      },
      borderRadius: {
        "mini-sm": "8px",
        "mini-md": "12px",
        "mini-lg": "18px",
        "mini-compact": "10px",
        "mini-xl": "14px",
      },
      fontSize: {
        "mini-caption": "10px",
        "mini-total": "17px",
        "mini-price": "22px",
      },
      boxShadow: {
        "mini-soft": "0 8px 24px rgba(28, 49, 78, 0.06)",
        "mini-card": "0 5px 15px rgba(26, 48, 78, 0.05)",
        "mini-row": "0 4px 12px rgba(26, 48, 78, 0.04)",
        "mini-header": "0 -8px 24px rgba(28, 49, 78, 0.07)",
      },
      maxWidth: {
        mini: "520px",
        "mini-hero": "270px",
      },
      spacing: {
        "4.5": "1.125rem",
        "9.5": "2.375rem",
        "12.5": "3.125rem",
      },
      aspectRatio: {
        product: "1.08",
        gallery: "1.15",
      },
      minHeight: {
        // AppShell owns the viewport accounting for route pages.
        page: "100%",
      },
      keyframes: {
        "skeleton-shimmer": {
          to: { backgroundPosition: "-200% 0" },
        },
      },
      animation: {
        "skeleton-shimmer": "skeleton-shimmer 1.3s linear infinite",
      },
      backgroundImage: {
        skeleton: "linear-gradient(100deg, #edf1f5 30%, #f8fafc 45%, #edf1f5 60%)",
      },
      backgroundSize: {
        "skeleton-size": "200% 100%",
      },
    },
  },
};
