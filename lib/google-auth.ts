/**
 * Google OAuth 2.0 + PKCE implementation
 *
 * Uses only packages already in the project:
 *   - expo-web-browser  (openAuthSessionAsync)
 *   - expo-secure-store (token storage)
 *   - expo-linking      (redirect URI)
 *
 * PKCE crypto uses Hermes built-in Web Crypto API (available in Expo SDK 54+).
 *
 * ─── Google Cloud Console setup (one-time) ────────────────────────────────────
 *  1. https://console.cloud.google.com → New Project
 *  2. APIs & Services → Enable "Google Drive API"
 *  3. OAuth Consent Screen → External → add your email as test user
 *  4. Credentials → Create OAuth 2.0 Client ID:
 *       Type: Web application
 *       Authorized redirect URIs: add the values printed by getRedirectUri()
 *  5. Copy the Client ID to your .env file:
 *       EXPO_PUBLIC_GOOGLE_CLIENT_ID=<your-web-client-id>
 *
 * For production builds you should also create:
 *   - iOS client ID  → EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS
 *   - Android client ID → EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID
 * ─────────────────────────────────────────────────────────────────────────────
 */

import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// ─── Constants ────────────────────────────────────────────────────────────────

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";

// Scope: appDataFolder = hidden folder only visible to this app in Drive
const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/drive.appdata",
].join(" ");

const SECURE_KEY_ACCESS_TOKEN  = "@financeflow_google_access_token";
const SECURE_KEY_REFRESH_TOKEN = "@financeflow_google_refresh_token";
const SECURE_KEY_EXPIRY        = "@financeflow_google_token_expiry";
const SECURE_KEY_USER_EMAIL    = "@financeflow_google_user_email";
const SECURE_KEY_USER_NAME     = "@financeflow_google_user_name";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface GoogleTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number; // Unix ms
}

export interface GoogleUser {
  email: string;
  name: string;
}

// ─── PKCE helpers (Hermes / Web Crypto) ──────────────────────────────────────

function base64urlEncode(buffer: Uint8Array): string {
  // Convert to base64 then make URL-safe
  const bytes = Array.from(buffer);
  const binary = bytes.map((b) => String.fromCharCode(b)).join("");
  const b64 = btoa(binary);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

async function generateCodeVerifier(): Promise<string> {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64urlEncode(array);
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return base64urlEncode(new Uint8Array(hash));
}

// ─── Redirect URI ─────────────────────────────────────────────────────────────

export function getGoogleRedirectUri(): string {
  // expo-linking creates the correct URI for each platform
  // On native: yourscheme://oauth/google-callback
  // On web: http://localhost:PORT/oauth/google-callback
  return Linking.createURL("/oauth/google-callback");
}

// ─── OAuth flow ───────────────────────────────────────────────────────────────

export async function signInWithGoogle(): Promise<{
  tokens: GoogleTokens;
  user: GoogleUser;
} | null> {
  const clientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error(
      "EXPO_PUBLIC_GOOGLE_CLIENT_ID não configurado.\n" +
      "Adicione ao seu .env e reinicie o Metro bundler."
    );
  }

  // 1. Generate PKCE pair
  const codeVerifier  = await generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  const redirectUri   = getGoogleRedirectUri();

  // 2. Build authorization URL
  const state = base64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
  const params = new URLSearchParams({
    client_id:             clientId,
    redirect_uri:          redirectUri,
    response_type:         "code",
    scope:                 SCOPES,
    code_challenge:        codeChallenge,
    code_challenge_method: "S256",
    state,
    access_type:           "offline",
    prompt:                "consent",   // always show consent to get refresh_token
  });

  const authUrl = `${GOOGLE_AUTH_URL}?${params.toString()}`;

  // 3. Open browser session — returns when user lands on redirect URI
  const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri, {
    showInRecents: false,
    preferEphemeralSession: true,
  });

  if (result.type !== "success" || !result.url) return null;

  // 4. Parse authorization code from callback URL
  const callbackUrl  = new URL(result.url);
  const code         = callbackUrl.searchParams.get("code");
  const returnedState = callbackUrl.searchParams.get("state");

  if (!code) throw new Error("Código de autorização não encontrado na resposta.");
  if (returnedState !== state) throw new Error("State inválido — possível ataque CSRF.");

  // 5. Exchange code for tokens
  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id:     clientId,
      redirect_uri:  redirectUri,
      grant_type:    "authorization_code",
      code_verifier: codeVerifier,
    }).toString(),
  });

  if (!tokenResponse.ok) {
    const err = await tokenResponse.text();
    throw new Error(`Falha ao trocar código por tokens: ${err}`);
  }

  const tokenData = await tokenResponse.json();
  const tokens: GoogleTokens = {
    accessToken:  tokenData.access_token,
    refreshToken: tokenData.refresh_token ?? null,
    expiresAt:    Date.now() + (tokenData.expires_in ?? 3600) * 1000,
  };

  // 6. Fetch user info
  const userInfoResponse = await fetch(
    "https://www.googleapis.com/oauth2/v3/userinfo",
    { headers: { Authorization: `Bearer ${tokens.accessToken}` } }
  );
  const userInfo = await userInfoResponse.json();
  const user: GoogleUser = {
    email: userInfo.email ?? "desconhecido",
    name:  userInfo.name  ?? "Usuário Google",
  };

  // 7. Persist everything
  await storeTokens(tokens, user);

  return { tokens, user };
}

// ─── Token refresh ────────────────────────────────────────────────────────────

export async function refreshGoogleToken(): Promise<GoogleTokens | null> {
  const clientId     = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
  const refreshToken = await getStoredRefreshToken();

  if (!clientId || !refreshToken) return null;

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type:    "refresh_token",
      refresh_token: refreshToken,
      client_id:     clientId,
    }).toString(),
  });

  if (!response.ok) return null;

  const data = await response.json();
  const tokens: GoogleTokens = {
    accessToken:  data.access_token,
    refreshToken: data.refresh_token ?? refreshToken, // Google may not return a new refresh token
    expiresAt:    Date.now() + (data.expires_in ?? 3600) * 1000,
  };

  await storeTokens(tokens, null);
  return tokens;
}

// ─── Get valid access token (auto-refresh) ───────────────────────────────────

export async function getValidAccessToken(): Promise<string | null> {
  const accessToken = await getStoredAccessToken();
  const expiryRaw   = await SecureStoreGet(SECURE_KEY_EXPIRY);
  const expiresAt   = expiryRaw ? parseInt(expiryRaw, 10) : 0;

  // Token still valid (with 2 min buffer)
  if (accessToken && Date.now() < expiresAt - 120_000) {
    return accessToken;
  }

  // Refresh
  const refreshed = await refreshGoogleToken();
  return refreshed?.accessToken ?? null;
}

// ─── Sign out ─────────────────────────────────────────────────────────────────

export async function signOutFromGoogle(): Promise<void> {
  try {
    const accessToken = await getStoredAccessToken();
    if (accessToken) {
      // Best-effort revoke
      await fetch(`${GOOGLE_REVOKE_URL}?token=${accessToken}`).catch(() => {});
    }
  } finally {
    await clearTokens();
  }
}

// ─── Stored session helpers ───────────────────────────────────────────────────

export async function getStoredGoogleUser(): Promise<GoogleUser | null> {
  const email = await SecureStoreGet(SECURE_KEY_USER_EMAIL);
  const name  = await SecureStoreGet(SECURE_KEY_USER_NAME);
  if (!email) return null;
  return { email, name: name ?? email };
}

export async function isGoogleConnected(): Promise<boolean> {
  const token = await SecureStoreGet(SECURE_KEY_ACCESS_TOKEN);
  return !!token;
}

// ─── Private helpers ──────────────────────────────────────────────────────────

async function storeTokens(tokens: GoogleTokens, user: GoogleUser | null): Promise<void> {
  await SecureStorePut(SECURE_KEY_ACCESS_TOKEN, tokens.accessToken);
  await SecureStorePut(SECURE_KEY_EXPIRY, String(tokens.expiresAt));
  if (tokens.refreshToken) {
    await SecureStorePut(SECURE_KEY_REFRESH_TOKEN, tokens.refreshToken);
  }
  if (user) {
    await SecureStorePut(SECURE_KEY_USER_EMAIL, user.email);
    await SecureStorePut(SECURE_KEY_USER_NAME,  user.name);
  }
}

async function clearTokens(): Promise<void> {
  const keys = [
    SECURE_KEY_ACCESS_TOKEN,
    SECURE_KEY_REFRESH_TOKEN,
    SECURE_KEY_EXPIRY,
    SECURE_KEY_USER_EMAIL,
    SECURE_KEY_USER_NAME,
  ];
  await Promise.all(keys.map((k) => SecureStoreDel(k)));
}

async function getStoredAccessToken(): Promise<string | null> {
  return SecureStoreGet(SECURE_KEY_ACCESS_TOKEN);
}
async function getStoredRefreshToken(): Promise<string | null> {
  return SecureStoreGet(SECURE_KEY_REFRESH_TOKEN);
}

// Web falls back to localStorage because SecureStore is native-only
function SecureStoreGet(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return Promise.resolve(localStorage.getItem(key));
  }
  return SecureStore.getItemAsync(key);
}
function SecureStorePut(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(key, value);
    return Promise.resolve();
  }
  return SecureStore.setItemAsync(key, value);
}
function SecureStoreDel(key: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.removeItem(key);
    return Promise.resolve();
  }
  return SecureStore.deleteItemAsync(key);
}
