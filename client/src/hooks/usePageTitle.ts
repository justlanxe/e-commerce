import { useEffect } from "react";

const SITE_NAME = "KST Merchandising";

/**
 * Sets the browser tab title.
 * Pass a page-specific title and it will be formatted as "Page | KST Merchandising".
 * Pass nothing or empty string to use just the site name.
 */
export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
    return () => {
      document.title = SITE_NAME;
    };
  }, [title]);
}
