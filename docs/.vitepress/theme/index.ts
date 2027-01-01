import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import HomePage from "./HomePage.vue";
import KeyPicker from "./KeyPicker.vue";
import "./brand.css";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    // index.md asks for this by name with `layout: home-page`.
    app.component("home-page", HomePage);
    app.component("KeyPicker", KeyPicker);
  },
} satisfies Theme;
