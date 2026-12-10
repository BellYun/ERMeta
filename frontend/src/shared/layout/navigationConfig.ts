import {
  BarChart3,
  Gauge,
  Layers,
  Network,
  NotebookText,
  Search,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { stripRouteLocaleFromPathname, withCurrentRouteLocale } from "@/shared/lib/localizedPath";

export function getNavigationConfig(pathname: string, patchAnalysisPatch?: string) {
  const route = stripRouteLocaleFromPathname(pathname);
  const isSection = (path: string) => route === path || route.startsWith(`${path}/`);
  const patchAnalysisPath = patchAnalysisPatch
    ? `/patch-analysis/${patchAnalysisPatch}`
    : "/patch-analysis";

  const link = <LabelKey extends string>(
    labelKey: LabelKey,
    href: string,
    icon: LucideIcon,
    { isActive = route === href, badge }: { isActive?: boolean; badge?: string } = {}
  ) => ({
    labelKey,
    href: withCurrentRouteLocale(pathname, href),
    icon,
    isActive,
    badge,
  });

  return {
    home: link("home", "/", BarChart3),
    primary: [
      link("characterRankings", "/rankings", BarChart3),
      link("characterAnalysis", "/character/1", Search, { isActive: isSection("/character") }),
      link("synergyRecommendation", "/synergy-detail", Network, {
        isActive: route === "/synergy-detail" || route === "/trio-builder",
      }),
      link("patchNotes", "/patches", NotebookText, { isActive: isSection("/patches") }),
    ],
    lab: [
      link("characterLab", "/character-lab", Layers, { isActive: isSection("/character-lab") }),
      link("characterRecommendation", "/character-recommendation", Sparkles, { badge: "BETA" }),
      link("patchAnalysisNav", patchAnalysisPath, Gauge, {
        isActive: isSection("/patch-analysis"),
      }),
      link("seasonRecap", "/season11-recap", Trophy),
    ],
  };
}
