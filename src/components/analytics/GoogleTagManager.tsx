/**
 * Site-wide Google Tag Manager container GTM-PZWQCCDC.
 * dataLayer is created while parsing the document so invoice and e-sign
 * helpers can queue events before gtm.js runs. The bootstrap that loads
 * the container waits for window load (`lazyOnload`). Root layout stays
 * mounted across App Router navigations, so client transitions do not
 * install the container again. `w[l]=w[l]||[]` keeps any dataLayer already
 * created here or by the existing GA4 snippet.
 */

import Script from "next/script";

export const GTM_CONTAINER_ID = "GTM-PZWQCCDC";

const GTM_DATALAYER_INIT = `window.dataLayer=window.dataLayer||[];`;

const GTM_BOOTSTRAP = `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-PZWQCCDC');`;

const GTM_NOSCRIPT = `<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-PZWQCCDC" height="0" width="0" style="display:none;visibility:hidden"></iframe>`;

export function GoogleTagManagerHead() {
  return (
    <>
      <script id="gtm-datalayer" dangerouslySetInnerHTML={{ __html: GTM_DATALAYER_INIT }} />
      <Script id="gtm-bootstrap" strategy="lazyOnload">
        {GTM_BOOTSTRAP}
      </Script>
    </>
  );
}

export function GoogleTagManagerNoScript() {
  return <noscript dangerouslySetInnerHTML={{ __html: GTM_NOSCRIPT }} />;
}
