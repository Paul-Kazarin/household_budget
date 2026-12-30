import { addsections } from "./ru/addsections";
import { analysis } from "./ru/analysis";
import { labels } from "./ru/labels";
import { loans } from "./ru/loans";
import { messages } from "./ru/messages";
import { signup } from "./ru/signup";
import { tabs } from "./ru/tabs";
import { texts } from "./ru/texts";
export const RU: Record<string, string> = { ...addsections, ...analysis, ...labels, ...loans, ...messages, ...signup, ...tabs, ...texts };
