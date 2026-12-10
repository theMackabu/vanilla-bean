import tailwindcss from "@tailwindcss/vite";

export default {
  meta: {
    lang: "en",
    title: "Roastery",
    description: "An example dashboard built with vanilla bean.",
  },
  vite: { plugins: [tailwindcss()] },
};
