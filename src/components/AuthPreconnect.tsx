"use client";

import { preconnect } from "react-dom";

/** Firebase Auth uses a no-CORS iframe and a classic script, so these hints omit crossorigin. */
export function AuthPreconnect() {
  preconnect("https://studiosislab.firebaseapp.com");
  preconnect("https://apis.google.com");
  return null;
}
