import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"

interface LoginResponse {
  access_token?: string
}

function readCredential(value: unknown): string | null {
  if (typeof value !== "string") {
    return null
  }

  const normalizedValue = value.trim()
  return normalizedValue.length > 0 ? normalizedValue : null
}

function readPositiveInteger(value: string | undefined, fallback: number): number {
  if (typeof value !== "string") {
    return fallback
  }

  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback
  }

  return parsed
}

const sessionMaxAgeSeconds = readPositiveInteger(
  process.env.NEXTAUTH_SESSION_MAX_AGE_SECONDS,
  60 * 60,
)

function isTrustedHostEnabled(): boolean {
  if (process.env.AUTH_TRUST_HOST === 'true') {
    return true
  }

  return process.env.NODE_ENV !== 'production'
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: isTrustedHostEnabled(),
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        username: { label: "Usuário", type: "text" },
        password: { label: "Senha", type: "password" },
      },
      async authorize(credentials) {
        const username = readCredential(credentials?.username)
        const password = readCredential(credentials?.password)

        if (!username || !password) {
          return null
        }

        // Validar contra backend NestJS
        const backendUrl = process.env.BACKEND_URL || "http://localhost:4000"
        const res = await fetch(`${backendUrl}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username,
            password,
          }),
        })

        if (!res.ok) return null

        const data: LoginResponse = await res.json()
        if (!data.access_token) {
          return null
        }

        // Backend retorna { access_token: "..." }
        return {
          id: username,
          name: username,
          backendToken: data.access_token,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // Guardar o JWT do backend no token NextAuth
      if (user) {
        token.backendToken = user.backendToken
      }
      return token
    },
    async session({ session, token }) {
      // Expor o JWT do backend na sessão
      session.backendToken =
        typeof token.backendToken === "string" ? token.backendToken : undefined
      return session
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: sessionMaxAgeSeconds,
  },
})




