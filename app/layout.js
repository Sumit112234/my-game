import { Inter } from "next/font/google"
import "./globals.css"
// import { SocketProvider } from "@/context/socket-context"
// import { GameProvider } from "@/context/game-context"
// import { AuthProvider } from "@/context/auth-context"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toaster"

const inter = Inter({ subsets: ["latin"] })

export const metadata = {
  title: "GameHub — Multiplayer Arena",
  description: "Choose your next match: multiplayer Snake.io, real-time Chess Master, or the four-player party game 16 Parchi.",
  generator: 'Sumit'
}

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f6f5fb",
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          {/* <AuthProvider>
            <SocketProvider>
              <GameProvider> */}
                {children}
                <Toaster />
              {/* </GameProvider>
            </SocketProvider>
          </AuthProvider> */}
        </ThemeProvider>
      </body>
    </html>
  )
}
