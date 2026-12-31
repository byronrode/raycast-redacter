import { defineConfig } from "vite";
import { dollars, NORMAL_CENTS } from "../src/plan.ts";

export default defineConfig({
  plugins: [
    {
      name: "cloakshot-price",
      transformIndexHtml(html) {
        return html.replace("PRO_AMOUNT", dollars(NORMAL_CENTS));
      },
    },
  ],
});
