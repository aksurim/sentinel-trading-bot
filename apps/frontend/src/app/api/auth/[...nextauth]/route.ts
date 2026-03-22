import NextAuth, { type NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';

interface LoginResponse {
  access_token: string;
}

interface JwtPayloadWithExp {
  exp: number;
}

interface AuthorizedUser {
  id: string;
  name: string;
  accessToken: string;
  accessTokenExp: number;
}

const SESSION_MAX_AGE_SECONDS = 60 * 60;

function isJwtPayloadWithExp(payload: unknown): payload is JwtPayloadWithExp {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }

  const maybeExp = (payload as Record<string, unknown>).exp;
  return typeof maybeExp === 'number';
}

function getJwtExp(accessToken: string): number | null {
  const tokenParts = accessToken.split('.');

  if (tokenParts.length !== 3) {
    return null;
  }

  try {
    const payloadRaw = Buffer.from(tokenParts[1], 'base64url').toString('utf-8');
    const payloadParsed: unknown = JSON.parse(payloadRaw);

    if (!isJwtPayloadWithExp(payloadParsed)) {
      return null;
    }

    return payloadParsed.exp;
  } catch {
    return null;
  }
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  jwt: {
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const authorizedUser = user as AuthorizedUser;
        token.backendAccessToken = authorizedUser.accessToken;
        token.backendAccessTokenExp = authorizedUser.accessTokenExp;
      }

      return token;
    },
    async session({ session, token }) {
      const accessToken = token.backendAccessToken;
      const accessTokenExp = token.backendAccessTokenExp;

      if (typeof accessToken === 'string') {
        session.accessToken = accessToken;
      }

      if (typeof accessTokenExp === 'number') {
        session.accessTokenExp = accessTokenExp;
      }

      return session;
    },
  },
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: {
          label: 'Usuario',
          type: 'text',
        },
        password: {
          label: 'Senha',
          type: 'password',
        },
      },
      async authorize(credentials) {
        const username = credentials?.username?.trim();
        const password = credentials?.password?.trim();

        if (!username || !password) {
          return null;
        }

        const backendUrl = process.env.BACKEND_URL;

        if (!backendUrl) {
          return null;
        }

        const response = await fetch(`${backendUrl}/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ username, password }),
        });

        if (!response.ok) {
          return null;
        }

        const data = (await response.json()) as LoginResponse;

        const accessTokenExp = getJwtExp(data.access_token);

        if (!data.access_token || accessTokenExp === null) {
          return null;
        }

        return {
          id: username,
          name: username,
          accessToken: data.access_token,
          accessTokenExp,
        };
      },
    }),
  ],
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };

