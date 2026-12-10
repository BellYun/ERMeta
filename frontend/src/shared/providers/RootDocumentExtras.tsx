import { Analytics } from "@vercel/analytics/next";
import Script from "next/script";
import { Suspense } from "react";
import { AdSenseScript } from "@/features/ads/components/AdSenseScript";
import { AmplitudeLoader } from "@/shared/providers/AmplitudeLoader";
import { GoogleAnalytics } from "@/shared/providers/GoogleAnalytics";
import { WebVitalsReporter } from "@/shared/providers/WebVitalsReporter";

export function RootDocumentExtras() {
  return (
    <>
      <Analytics />
      <AmplitudeLoader />
      <WebVitalsReporter />
      <GoogleAnalytics />
      <Suspense fallback={null}>
        <AdSenseScript />
      </Suspense>
      {process.env.NEXT_PUBLIC_SENTRY_DSN && (
        <Script
          src={`https://js.sentry-cdn.com/${process.env.NEXT_PUBLIC_SENTRY_DSN.match(/\/\/(.+?)@/)?.[1]}.min.js`}
          crossOrigin="anonymous"
          strategy="lazyOnload"
        />
      )}
    </>
  );
}
