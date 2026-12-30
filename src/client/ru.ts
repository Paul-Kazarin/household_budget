import { addsections } from "./ru/addsections";
import { labels } from "./ru/labels";
import { loans } from "./ru/loans";
import { messages } from "./ru/messages";
import { signup } from "./ru/signup";
import { tabs } from "./ru/tabs";
import { texts } from "./ru/texts";
export const RU: Record<string, string> = { ...addsections, ...labels, ...loans, ...messages, ...signup, ...tabs, ...texts };
