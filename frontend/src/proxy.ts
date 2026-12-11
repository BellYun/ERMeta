import { NextRequest, NextResponse } from "next/server";
import { getRepresentativeWeaponCode } from "@/features/character/lib/weaponMap";
import {
  FORECAST_PATCH_VERSION,
  isPublicPatchVersion,
} from "@/features/patches/lib/publicPatchVersion";
import { parseSynergyShareSelection } from "@/features/synergy/lib/synergyShare";
import { DEFAULT_ROUTE_LOCALE, LANGUAGE_BY_ROUTE_LOCALE } from "@/i18n/routing";
import { LANGUAGE_COOKIE } from "@/shared/lib/detectLanguage";
import { getRouteLocaleSegmentFromPathname } from "@/shared/lib/localizedPath";

const COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // 1년

function applyLanguageCookie(response: NextResponse, cookieLanguage: string) {
  response.cookies.set(LANGUAGE_COOKIE, cookieLanguage, {
    maxAge: COOKIE_MAX_AGE,
    path: "/",
    sameSite: "lax",
  });
}

function getSynergyDetailRedirectPathname(pathname: string, routeLocale: string | null) {
  const localizedSynergyPathname = routeLocale ? `/${routeLocale}/synergy` : "/synergy";
  if (pathname !== localizedSynergyPathname && pathname !== `${localizedSynergyPathname}/`) {
    return null;
  }

  return routeLocale ? `/${routeLocale}/synergy-detail` : "/synergy-detail";
}

function getSynergyShareSelection(pathname: string, routeLocale: string | null) {
  const localizedPrefix = routeLocale ? `/${routeLocale}` : "";
  const sharePrefix = `${localizedPrefix}/synergy-detail/share/`;
  if (!pathname.startsWith(sharePrefix)) return null;

  const selection = pathname.slice(sharePrefix.length).replace(/\/$/, "");
  if (!selection || selection.includes("/")) return null;
  return selection;
}

function getCharacterCodeFromPathname(pathname: string, routeLocale: string | null) {
  const segments = pathname.split("/").filter(Boolean);
  const expectedCharacterIndex = routeLocale ? 1 : 0;

  if (
    segments.length !== expectedCharacterIndex + 2 ||
    segments[expectedCharacterIndex] !== "character"
  ) {
    return null;
  }

  const code = Number.parseInt(segments[expectedCharacterIndex + 1], 10);
  return Number.isFinite(code) ? code : null;
}

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const [, language, section, version, ...rest] = pathname.replace(/\/$/, "").split("/");
  if (
    (language === "zh-Hans" || language === "zh-Hant") &&
    (section === "patches" || section === "patch-analysis") &&
    rest.length === 0 &&
    version === FORECAST_PATCH_VERSION
  )
    return NextResponse.next();
  const routeLocale = getRouteLocaleSegmentFromPathname(pathname);
  const cookieLanguage = routeLocale
    ? LANGUAGE_BY_ROUTE_LOCALE[routeLocale]
    : LANGUAGE_BY_ROUTE_LOCALE[DEFAULT_ROUTE_LOCALE];

  if (pathname === "/synergy-detail/opengraph-image") {
    return NextResponse.next();
  }

  const localizedPath = routeLocale ? pathname.slice(routeLocale.length + 1) : pathname;
  const patchVersion = /^\/(?:patches|patch-analysis|patch-forecast)\/(\d+\.\d+)\/?$/.exec(
    localizedPath
  )?.[1];
  if (patchVersion && !isPublicPatchVersion(patchVersion)) {
    const notFoundUrl = request.nextUrl.clone();
    notFoundUrl.pathname = "/_not-found";

    const response = NextResponse.rewrite(notFoundUrl, { status: 404 });
    applyLanguageCookie(response, cookieLanguage);
    return response;
  }

  const characterCode = getCharacterCodeFromPathname(pathname, routeLocale);
  if (characterCode != null && !request.nextUrl.searchParams.has("weapon")) {
    const representativeWeapon = getRepresentativeWeaponCode(characterCode);
    if (representativeWeapon != null) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.searchParams.set("weapon", String(representativeWeapon));

      const response = NextResponse.redirect(redirectUrl, 307);
      applyLanguageCookie(response, cookieLanguage);
      return response;
    }
  }

  const shareSelection = getSynergyShareSelection(pathname, routeLocale);
  if (shareSelection && !parseSynergyShareSelection(shareSelection)) {
    const invalidShareUrl = request.nextUrl.clone();
    invalidShareUrl.pathname = `/${routeLocale ?? DEFAULT_ROUTE_LOCALE}/synergy-detail/share-invalid`;

    const response = NextResponse.rewrite(invalidShareUrl, { status: 404 });
    applyLanguageCookie(response, cookieLanguage);
    return response;
  }

  const synergyDetailRedirectPathname = getSynergyDetailRedirectPathname(pathname, routeLocale);

  if (synergyDetailRedirectPathname) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = synergyDetailRedirectPathname;

    const response = NextResponse.redirect(redirectUrl, 308);
    applyLanguageCookie(response, cookieLanguage);
    return response;
  }

  if (!routeLocale) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname =
      pathname === "/" ? `/${DEFAULT_ROUTE_LOCALE}` : `/${DEFAULT_ROUTE_LOCALE}${pathname}`;

    const response = NextResponse.rewrite(rewriteUrl);
    applyLanguageCookie(response, cookieLanguage);
    return response;
  }

  const response = NextResponse.next();
  applyLanguageCookie(response, cookieLanguage);

  return response;
}

// 정적 자산/내부 라우트에서는 미들웨어 스킵 (불필요한 edge 호출 줄이기)
export const config = {
  matcher: [
    "/((?!_next/|favicon\\.ico|robots\\.txt|ads\\.txt|sitemap|manifest|apple-icon|icon|brand/|sprites/|images/|lab(?:/|$)|landing|character-test|performance-lab/|characters/|CharactER/|weapon-icons/|TraitSkill/|Item/|ItemIcon_|l10n/|data/|api/).*)",
  ],
};
