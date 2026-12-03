import { OAuth2Client } from "google-auth-library";

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface GoogleVerifier {
  verify(idToken: string): Promise<GoogleIdentity>;
}

/** Google kimlik belirtecini (ID token) Google'ın imza anahtarlarıyla doğrular. */
export function createGoogleVerifier(clientIds: string[]): GoogleVerifier {
  const client = new OAuth2Client();
  return {
    async verify(idToken) {
      if (!clientIds.length) throw new Error("GOOGLE_CLIENT_IDS tanımlı değil.");
      const ticket = await client.verifyIdToken({ idToken, audience: clientIds });
      const payload = ticket.getPayload();
      if (!payload?.sub || !payload.email) throw new Error("Google belirteci eksik.");
      return { sub: payload.sub, email: payload.email, emailVerified: payload.email_verified === true, name: payload.name };
    },
  };
}
