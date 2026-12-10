export interface TestCredentials {
  email: string;
  username: string;
  password: string;
}

function verificationTokenFrom(url: unknown): string {
  if (typeof url !== 'string') {
    throw new Error('Expected a devVerificationUrl in the response.');
  }
  const token = new URL(url).searchParams.get('verify');
  if (!token) throw new Error('Verification URL did not include a token.');
  return token;
}

async function verify(baseUrl: string, token: string): Promise<string> {
  const response = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (response.status !== 200) {
    throw new Error(`Verification failed with status ${response.status}.`);
  }
  return (await response.json() as { token: string }).token;
}

/**
 * Registers a user and completes email verification, returning the session token.
 * If the account already exists it signs in instead.
 */
export async function registerAndGetToken(
  baseUrl: string,
  credentials: TestCredentials,
): Promise<string> {
  const register = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  const registerBody = await register.json() as { devVerificationUrl?: string; error?: string };

  if (register.status === 201) {
    return verify(baseUrl, verificationTokenFrom(registerBody.devVerificationUrl));
  }

  if (register.status === 409) {
    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emailOrUsername: credentials.username,
        password: credentials.password,
      }),
    });

    if (login.status === 200) {
      return (await login.json() as { token: string }).token;
    }

    // Account exists but was never verified: request a fresh link and verify.
    if (login.status === 403) {
      const resend = await fetch(`${baseUrl}/api/auth/resend-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername: credentials.username }),
      });
      const resendBody = await resend.json() as { devVerificationUrl?: string };
      return verify(baseUrl, verificationTokenFrom(resendBody.devVerificationUrl));
    }

    throw new Error(`Login failed with status ${login.status}.`);
  }

  throw new Error(
    `Registration failed with status ${register.status}: ${registerBody.error ?? 'unknown error'}`,
  );
}
