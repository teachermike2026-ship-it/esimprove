import type { TranslationKey } from "../en";
import { android } from "./android";
import { frAppShop } from "../app-shop";
import { common } from "./common";
import { publicMessages as publicMessages } from "./public";
import { account } from "./account";
import { content } from "./content";

export const fr: Record<TranslationKey, string> = {
  ...android,
  ...frAppShop,
  ...common,
  ...publicMessages,
  ...account,
  ...content,
};