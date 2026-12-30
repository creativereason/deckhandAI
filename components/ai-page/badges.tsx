import { Bot, Sparkles, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export const BotBadge = () => <Badge variant="info"><Bot aria-hidden />Your bots</Badge>;
export const AiBadge = () => <Badge variant="ai"><Sparkles aria-hidden />Deckhand&apos;s AI</Badge>;
export const YouBadge = () => <Badge variant="outline"><UserRound aria-hidden />You</Badge>;
export const OffBadge = () => <Badge variant="outline">Off</Badge>;
