import type { TranslationKey } from "../en";
import { android } from "./android";
import { esAppShop } from "../app-shop";
import { esAppStore } from "../app-store";
import { common } from "./common";
import { publicMessages as publicMessages } from "./public";
import { account } from "./account";
import { content } from "./content";

export const es: Record<TranslationKey, string> = {
  ...android,
  ...esAppShop,
  ...esAppStore,
  ...common,
  ...publicMessages,
  ...account,
  ...content,
};