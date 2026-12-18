import type { TranslationKey } from "../en";
import { android } from "./android";
import { arAppShop } from "../app-shop";
import { arAppStore } from "../app-store";
import { common } from "./common";
import { publicMessages } from "./public";
import { account } from "./account";
import { content } from "./content";

export const ar: Record<TranslationKey, string> = {
  ...android,
  ...arAppShop,
  ...arAppStore,
  ...common,
  ...publicMessages,
  ...account,
  ...content,
};
