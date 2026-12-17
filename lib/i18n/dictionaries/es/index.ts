import type { TranslationKey } from "../en";
import { android } from "./android";
import { esAppShop } from "../app-shop";
import { common } from "./common";
import { publicMessages as publicMessages } from "./public";
import { account } from "./account";
import { content } from "./content";

export const es: Record<TranslationKey, string> = {
  ...android,
  ...esAppShop,
  ...common,
  ...publicMessages,
  ...account,
  ...content,
};